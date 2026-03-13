import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface GenerationResult {
  markdown: string;
  mermaid: string;
  cross_reference: string;
  risks: string[];
  dashboard: {
    estimated_days: number;
    complexity: 'Low' | 'Medium' | 'High';
    key_areas: string[];
  };
  system_mermaid: string;
}

export async function generateGuidance(
  pdfText: string,
  modelName: string,
  painterStyle: string,
  customPrompt: string,
  language: string,
  signal?: AbortSignal
): Promise<GenerationResult> {
  const stylePrompt =
    painterStyle !== 'Normal (無風格)'
      ? `\n\n請以 ${painterStyle} 的藝術風格與語氣來撰寫這份醫療文件，並在適當處加入其藝術哲學的比喻，但務必保持 Markdown 審查清單的專業性與完整性。`
      : '';

  const langPrompt = language === 'English' ? '\n\nOutput language: English.' : '\n\nOutput language: 繁體中文.';

  const systemInstruction = customPrompt + stylePrompt + langPrompt;

  const generatePromise = ai.models.generateContent({
    model: modelName,
    contents: pdfText.substring(0, 30000), // Truncate to avoid massive tokens if needed
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          markdown: {
            type: Type.STRING,
            description: 'The main guidance and checklist in Markdown format.',
          },
          mermaid: {
            type: Type.STRING,
            description: 'Mermaid.js flowchart code representing the system components and testing requirements.',
          },
          cross_reference: {
            type: Type.STRING,
            description: 'Global standards cross-reference (e.g., FDA Product Code, ISO standards).',
          },
          risks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Top 3 critical failures or risks for this device.',
          },
          dashboard: {
            type: Type.OBJECT,
            properties: {
              estimated_days: { type: Type.INTEGER, description: 'Estimated review days' },
              complexity: { type: Type.STRING, description: 'Complexity: Low, Medium, or High' },
              key_areas: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Key review areas' },
            },
            required: ['estimated_days', 'complexity', 'key_areas'],
          },
          system_mermaid: {
            type: Type.STRING,
            description: 'Mermaid.js syntax for a mindmap or flowchart showing the product system component architecture (e.g., anchoring components, bridging components) and corresponding testing requirements. Do NOT wrap in markdown code blocks, just the raw mermaid code.',
          },
        },
        required: ['markdown', 'mermaid', 'cross_reference', 'risks', 'dashboard', 'system_mermaid'],
      },
    },
  });

  let response;
  if (signal) {
    const abortPromise = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('AbortError')));
    });
    response = await Promise.race([generatePromise, abortPromise]);
  } else {
    response = await generatePromise;
  }

  if (!response.text) {
    throw new Error('Failed to generate content');
  }

  return JSON.parse(response.text) as GenerationResult;
}

export async function askQuestion(
  pdfText: string,
  question: string,
  history: { role: 'user' | 'model'; parts: { text: string }[] }[]
): Promise<string> {
  const chat = ai.chats.create({
    model: 'gemini-3.1-flash-preview',
    config: {
      systemInstruction: `You are an expert medical device reviewer assistant. Answer the user's question based on the provided document text.\n\nDocument Text:\n${pdfText.substring(0, 30000)}`,
    },
  });

  // Since we don't have a way to set history directly in create(), we just send the question.
  // For a real chat, we'd maintain the chat instance or pass history in the prompt.
  // To keep it simple, we'll just pass the history as part of the message.
  
  const historyText = history.map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.parts[0].text}`).join('\n');
  const fullMessage = `Chat History:\n${historyText}\n\nUser: ${question}`;

  const response = await chat.sendMessage({ message: fullMessage });
  return response.text || 'No response';
}
