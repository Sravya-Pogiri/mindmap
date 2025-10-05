import React, { useState, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { generateMindMapData } from './ai-logic.js';
import './index.css';

// --- VOICE RECORDER & TRANSCRIPTION COMPONENT ---
function VoiceView({ onGenerate }) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcription, setTranscription] = useState('');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const handleStartRecording = async () => {
    setTranscription('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.addEventListener('dataavailable', (event) => {
        audioChunksRef.current.push(event.data);
      });

      mediaRecorder.addEventListener('stop', handleStopRecording);

      audioChunksRef.current = [];
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone. Please ensure permission is granted.");
    }
  };

  const handleStopRecording = async () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      // The transcription logic will be triggered by the 'stop' event listener
      setIsRecording(false);
      setIsTranscribing(true);

      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      await transcribeAudio(audioBlob);

      // Clean up the stream
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  const transcribeAudio = async (audioBlob) => {
    const apiKey = import.meta.env.VITE_ELEVEN_LABS_API_KEY;
    if (!apiKey) {
      alert("ElevenLabs API key is not configured.");
      setIsTranscribing(false);
      return;
    }

    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.webm');
    // As per ElevenLabs API docs for speech-to-text
    formData.append('model_id', 'scribe_v1'); 

    try {
      const response = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`API Error: ${errorData.detail?.message || response.statusText}`);
      }

      const result = await response.json();
      setTranscription(result.text);
    } catch (error) {
      console.error("Error transcribing audio:", error);
      setTranscription(`Error: ${error.message}`);
    } finally {
      setIsTranscribing(false);
    }
  };

  return (
    <div className="voice-view">
      <div className="voice-controls">
        <button
          onClick={isRecording ? handleStopRecording : handleStartRecording}
          className={`record-button ${isRecording ? 'recording' : ''}`}
          disabled={isTranscribing}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.49 6-3.31 6-6.72h-1.7z"></path>
          </svg>
          <span>{isRecording ? 'Stop Recording' : 'Start Recording'}</span>
        </button>
      </div>
      <div className="transcription-container">
        {isTranscribing && <div className="loading-spinner"></div>}
        {!isTranscribing && (
          <p className={!transcription ? 'placeholder' : ''}>
            {transcription || 'Your transcribed text will appear here...'}
          </p>
        )}
      </div>
      <div className="generate-button-container" style={{ marginTop: '20px', textAlign: 'center' }}>
        <button
          onClick={() => onGenerate(transcription)}
          disabled={!transcription.trim() || isTranscribing}
        >
          Generate Mind Map
        </button>
      </div>
    </div>
  );
}


function App() {
  const [noteText, setNoteText] = useState('');
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  
  const [activeView, setActiveView] = useState('mindmap');
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  
  const svgRef = useRef();
  const simulationRef = useRef();

  const handleProcessNote = async (textOverride) => {
    const textToProcess = typeof textOverride === 'string' ? textOverride : noteText;

    if (!textToProcess.trim()) {
      alert("Please enter some notes first!");
      return;
    }

    setActiveView('mindmap');
    setIsLoading(true);
    setGraphData({ nodes: [], links: [] });
    setCurrentCardIndex(0);
    setIsFlipped(false);
    
    const result = await generateMindMapData(textToProcess);
    
    setGraphData(result);
    setIsLoading(false);
  };

  const handleGenerateFromVoice = (transcription) => {
    if (!transcription || !transcription.trim()) {
        alert("Transcription is empty. Please record your voice first.");
        return;
    }
    setNoteText(transcription);
    handleProcessNote(transcription);
  };

  const handleNodeClick = (event, d) => {
    event.stopPropagation(); 
    setSelectedNode(d);
  };

  const handleNextCard = () => {
    setIsFlipped(false);
    setCurrentCardIndex((prevIndex) => (prevIndex + 1) % graphData.nodes.length);
  };

  const handlePrevCard = () => {
    setIsFlipped(false);
    setCurrentCardIndex((prevIndex) => (prevIndex - 1 + graphData.nodes.length) % graphData.nodes.length);
  };

  useEffect(() => {
    if (activeView !== 'mindmap' || !svgRef.current || !graphData.nodes.length) {
        const svg = d3.select(svgRef.current);
        svg.selectAll('*').remove();
        return;
    };

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = svgRef.current.clientWidth;
    const height = svgRef.current.clientHeight;

    const g = svg.append('g');

    const zoom = d3.zoom()
      .scaleExtent([0.1, 10])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });
    
    svg.call(zoom);

    const simulation = d3.forceSimulation(graphData.nodes)
      .force('link', d3.forceLink(graphData.links).id(d => d.id).distance(120))
      .force('charge', d3.forceManyBody().strength(-500))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(60));

    simulationRef.current = simulation;

    svg.append('defs').append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', 25)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('svg:path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', '#4b5563');

    const link = g.append('g')
      .selectAll('line')
      .data(graphData.links)
      .join('line')
      .attr('stroke', '#4b5563')
      .attr('stroke-width', 2)
      .attr('marker-end', 'url(#arrowhead)');

    const node = g.append('g')
      .selectAll('g')
      .data(graphData.nodes)
      .join('g')
      .style('cursor', 'pointer')
      .on('click', handleNodeClick)
      .call(d3.drag()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended));

    node.append('circle')
      .attr('r', 20)
      .attr('fill', d => d.isIncorrect ? '#ef4444' : '#3b82f6')
      .attr('stroke', '#fff')
      .attr('stroke-width', 2);

    node.append('text')
      .text(d => d.id)
      .attr('x', 0)
      .attr('y', 35)
      .attr('text-anchor', 'middle')
      .attr('fill', d => d.isIncorrect ? '#fca5a5' : '#c9d1d9')
      .attr('font-size', '12px')
      .attr('font-weight', '500');

    simulation.on('tick', () => {
      link
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);

      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    function dragstarted(event) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      event.subject.fx = event.subject.x;
      event.subject.fy = event.subject.y;
    }

    function dragged(event) {
      event.subject.fx = event.x;
      event.subject.fy = event.y;
    }

    function dragended(event) {
      if (!event.active) simulation.alphaTarget(0);
      event.subject.fx = null;
      event.subject.fy = null;
    }

    return () => {
      simulation.stop();
    };
  }, [graphData, activeView]);

  const currentCard = graphData.nodes[currentCardIndex];

  return (
    <div className="app-layout">
      {selectedNode && (
        <div className="modal-overlay" onClick={() => setSelectedNode(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{selectedNode.id}</h3>
              <button className="modal-close" onClick={() => setSelectedNode(null)}>
                &times;
              </button>
            </div>
            <p className="modal-summary">{selectedNode.summary}</p>
          </div>
        </div>
      )}

      <header>
        <div className="header-tabs">
          <span 
            className={`header-tab ${activeView === 'mindmap' ? 'active' : ''}`}
            onClick={() => setActiveView('mindmap')}
          >
            Mind Map
          </span>
          <span 
            className={`header-tab ${activeView === 'flashcards' ? 'active' : ''}`}
            onClick={() => setActiveView('flashcards')}
          >
            Flashcards
          </span>
           <span 
            className={`header-tab ${activeView === 'voice' ? 'active' : ''}`}
            onClick={() => setActiveView('voice')}
          >
            Voice
          </span>
        </div>
      </header>
      <aside>
        <div className="sidebar-content">
          <div className="note-section">
            <h2 className="section-title">Your Notes</h2>
            <textarea
              className="note-textarea"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Enter notes here..."
            />
            <button onClick={() => handleProcessNote()} disabled={isLoading}>
              {isLoading ? 'Generating...' : 'Generate Mind Map'}
            </button>
          </div>
        </div>
      </aside>
      <main>
        {isLoading && <div className="loading-overlay"><div></div></div>}
        
        {activeView !== 'voice' && !isLoading && graphData.nodes.length === 0 && (
          <div className="placeholder-text">
            <div>
              <p>No data yet</p>
              <p>Enter some notes and click "Generate Mind Map"</p>
            </div>
          </div>
        )}

        {/* --- CONDITIONAL RENDERING FOR VIEWS --- */}
        {activeView === 'voice' && <VoiceView onGenerate={handleGenerateFromVoice} />}

        {!isLoading && graphData.nodes.length > 0 && (
          <>
            {activeView === 'mindmap' && (
              <svg ref={svgRef} className="mind-map-svg" />
            )}

            {activeView === 'flashcards' && (
              <div className="flashcard-view">
                <div className="flashcard-container" onClick={() => setIsFlipped(!isFlipped)}>
                  <div className={`flashcard ${isFlipped ? 'is-flipped' : ''}`}>
                    <div className="flashcard-front">
                      {currentCard.id}
                    </div>
                    <div className="flashcard-back">
                      {currentCard.summary}
                    </div>
                  </div>
                </div>
                <div className="flashcard-nav">
                  <button onClick={handlePrevCard}>&larr; Previous</button>
                  <span>{currentCardIndex + 1} / {graphData.nodes.length}</span>
                  <button onClick={handleNextCard}>Next &rarr;</button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;