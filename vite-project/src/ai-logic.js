// src/ai-logic.js

// import OpenAI from "openai";

// const openai = new OpenAI({
//   apiKey: import.meta.env.VITE_OPENAI_API_KEY,
//   dangerouslyAllowBrowser: true 
// });

// // NEW & IMPROVED: This function now gets a summary AND a fact-check in one call.
// async function enhanceNodeData(nodes, contextText) {
//   const enhancedNodes = await Promise.all(nodes.map(async (node) => {
//     const processPrompt = `
//       Based on the provided text context, analyze the concept "${node.id}".
//       Return ONLY a valid JSON object with two keys:
//       1. "isCorrect": A boolean value. It should be false if the concept is contradicted by the text, otherwise true.
//       2. "summary": A brief, one or two-sentence summary of the concept based ONLY on the provided text.

//       Context Text: """${contextText}"""
//     `;

//     try {
//       const response = await openai.chat.completions.create({
//         model: "gpt-4o-mini",
//         messages: [{ role: "user", content: processPrompt }],
//         response_format: { type: "json_object" },
//       });

//       const result = JSON.parse(response.choices[0].message.content);
      
//       return { 
//         ...node, 
//         isIncorrect: !result.isCorrect, // Note: we map isCorrect:false to isIncorrect:true
//         summary: result.summary 
//       };

//     } catch (error) {
//       console.error("Error enhancing node:", node.id, error);
//       // Provide a safe fallback if the API call fails
//       return { 
//         ...node, 
//         isIncorrect: false, 
//         summary: "Could not generate a summary for this topic." 
//       };
//     }
//   }));

//   return enhancedNodes;
// }

// // Your existing function, now updated to call the new enhancer function
// export async function generateMindMapData(noteText) {
//   console.log("Sending text to AI for mind map generation:", noteText);

//   const generationPrompt = `
//     From the following student notes, extract the key concepts and their relationships.
//     Return ONLY a valid JSON object with two keys: "nodes" and "links".
//     Each node's "id" MUST be the name of the concept.
//     Each node must have a "group" number. Assign the same group number to closely related concepts.
//     Each link's "source" and "target" MUST correspond to a node's "id".
//     EXAMPLE: For the text "The Earth revolves around the Sun.", the output should be: { "nodes": [ { "id": "Earth", "group": 1 }, { "id": "Sun", "group": 1 } ], "links": [ { "source": "Earth", "target": "Sun" } ] }
//     Notes to process: """${noteText}"""
//   `;

//   try {
//     const response = await openai.chat.completions.create({
//       model: "gpt-4o-mini",
//       messages: [{ role: "user", content: generationPrompt }],
//       response_format: { type: "json_object" },
//     });

//     const jsonData = JSON.parse(response.choices[0].message.content);
//     console.log("AI Response (Mind Map):", jsonData);
    
//     // **UPDATED STEP**: Call the new enhancer function
//     const enhancedNodes = await enhanceNodeData(jsonData.nodes, noteText);
    
//     // Return the original links but with the updated, enhanced nodes
//     const finalData = { nodes: enhancedNodes, links: jsonData.links };
//     console.log("Final Data (with summaries and fact-checks):", finalData);
    
//     return finalData;

//   } catch (error) {
//     console.error("Error fetching from OpenAI:", error);
//     return { nodes: [{id: "Error processing notes", summary: "An error occurred."}], links: [] };
//   }
// }


// Import the GoogleGenerativeAI package
import { GoogleGenerativeAI } from "@google/generative-ai";

// Initialize the Gemini client
const genAI = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY);

// This function gets a summary AND a fact-check for each concept in one call.
async function enhanceNodeData(nodes, contextText) {
  // Get the Gemini model with JSON output configuration
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: { responseMimeType: "application/json" },
  });

  const enhancedNodes = await Promise.all(nodes.map(async (node) => {
    const processPrompt = `
      Based on the provided text context, analyze the concept "${node.id}".
      Return ONLY a valid JSON object with two keys:
      1. "isCorrect": A boolean value. It should be false if the concept is contradicted by the text, otherwise true.
      2. "summary": A brief, one or two-sentence summary of the concept based ONLY on the provided text.

      Context Text: """${contextText}"""
    `;

    try {
      const result = await model.generateContent(processPrompt);
      const response = result.response;
      const jsonResult = JSON.parse(response.text());
      
      return { 
        ...node, 
        isIncorrect: !jsonResult.isCorrect, // Map isCorrect:false to isIncorrect:true
        summary: jsonResult.summary 
      };

    } catch (error) {
      console.error("Error enhancing node with Gemini:", node.id, error);
      // Provide a safe fallback if the API call fails
      return { 
        ...node, 
        isIncorrect: false, 
        summary: "Could not generate a summary for this topic." 
      };
    }
  }));

  return enhancedNodes;
}

// This function generates the initial mind map structure and then enhances it.
export async function generateMindMapData(noteText) {
  console.log("Sending text to Gemini for mind map generation:", noteText);

  // Get the Gemini model with JSON output configuration
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: { responseMimeType: "application/json" },
  });

  const generationPrompt = `
    From the following student notes, extract the key concepts and their relationships.
    Return ONLY a valid JSON object with two keys: "nodes" and "links".
    Each node's "id" MUST be the name of the concept.
    Each node must have a "group" number. Assign the same group number to closely related concepts.
    Each link's "source" and "target" MUST correspond to a node's "id".
    EXAMPLE: For the text "The Earth revolves around the Sun.", the output should be: { "nodes": [ { "id": "Earth", "group": 1 }, { "id": "Sun", "group": 1 } ], "links": [ { "source": "Earth", "target": "Sun" } ] }
    Notes to process: """${noteText}"""
  `;

  try {
    const result = await model.generateContent(generationPrompt);
    const response = result.response;

    const text = response.text();
    console.log("Raw Gemini Response Text:", text); // <-- THIS IS THE KEY

    const jsonData = JSON.parse(response.text());
    console.log("Gemini Response (Mind Map):", jsonData);
    
    // Call the enhancer function to add summaries and fact-checks
    const enhancedNodes = await enhanceNodeData(jsonData.nodes, noteText);
    
    // Return the original links but with the updated, enhanced nodes
    const finalData = { nodes: enhancedNodes, links: jsonData.links };
    console.log("Final Data (with summaries and fact-checks):", finalData);
    
    return finalData;

  } catch (error) {
    console.error("Error fetching from Gemini:", error);
    return { nodes: [{id: "Error processing notes", summary: "An error occurred."}], links: [] };
  }
}