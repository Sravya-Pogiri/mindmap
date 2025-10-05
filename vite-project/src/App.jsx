import React, { useState, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { generateMindMapData } from './ai-logic.js';
import './index.css';

function App() {
  const [noteText, setNoteText] = useState('');
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  
  // --- NEW STATE FOR FLASHCARDS ---
  const [activeView, setActiveView] = useState('mindmap'); // 'mindmap' or 'flashcards'
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  
  const svgRef = useRef();
  const simulationRef = useRef();

  const handleProcessNote = async () => {
    if (!noteText.trim()) {
      alert("Please enter some notes first!");
      return;
    }
    setIsLoading(true);
    setGraphData({ nodes: [], links: [] });
    setCurrentCardIndex(0); // Reset flashcard index
    setIsFlipped(false); // Reset flip state
    
    const result = await generateMindMapData(noteText);
    
    setGraphData(result);
    setIsLoading(false);
  };

  const handleNodeClick = (event, d) => {
    event.stopPropagation(); 
    setSelectedNode(d);
  };

  // --- FLASHCARD NAVIGATION LOGIC ---
  const handleNextCard = () => {
    setIsFlipped(false); // Unflip card on navigation
    setCurrentCardIndex((prevIndex) => (prevIndex + 1) % graphData.nodes.length);
  };

  const handlePrevCard = () => {
    setIsFlipped(false); // Unflip card on navigation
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
  }, [graphData, activeView]); // Re-run effect when activeView changes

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
            <button onClick={handleProcessNote} disabled={isLoading}>
              {isLoading ? 'Generating...' : 'Generate Mind Map'}
            </button>
          </div>
          <div className="history-section">
            <h2 className="section-title">History</h2>
            <button className="sidebar-button">Biology</button>
            <button className="sidebar-button">Abstract Algebra</button>
          </div>
        </div>
      </aside>
      <main>
        {isLoading && <div className="loading-overlay"><div></div></div>}
        
        {!isLoading && graphData.nodes.length === 0 && (
          <div className="placeholder-text">
            <div>
              <p>No data yet</p>
              <p>Enter some notes and click "Generate Mind Map"</p>
            </div>
          </div>
        )}

        {/* --- CONDITIONAL RENDERING FOR VIEWS --- */}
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
