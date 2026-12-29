
import axios from 'axios';
import config from '../config/index.js';
import { safeJsonParse } from './safeJsonParse.js';


const ollama = axios.create({
  baseURL: config.ollama.baseUrl,
  timeout: config.ollama.timeoutMs
});

// Quick startup ping to see if Ollama is running (fails fast with a 3s timeout)
export async function checkOllama() {
  await ollama.get('/api/tags', { timeout: 3000 });
  console.log(`[Ollama] Connected — ${config.ollama.baseUrl}`);
}


function buildOllamaError(error) {
  let status = 503;
  let message = 'AI analysis is unavailable. Please try again shortly.';

  if (error.code === 'ECONNABORTED') {
    status = 504;
    message = 'AI analysis is unavailable: the model timed out. Please retry.';
  } else if (error.code === 'ECONNREFUSED') {

    message = 'AI analysis is unavailable: Ollama server is not running.';
  } else if (error.response) {
    status = 502;
    message = `AI analysis is unavailable: Ollama returned status ${error.response.status}.`;
  }

  const failure = new Error(message);
  failure.status = status;
  failure.cause = error; // Preserve the original Axios error for debugging

  return failure;
}

export async function generateJson(
  prompt,
  systemMessage = '',
  model = config.ollama.chatModel,
  generationOptions = {}
) {
  try {
    const jsonRule = 'You are a strict JSON API. Output ONLY valid JSON with no markdown code blocks or extra text.';

    const response = await ollama.post('/api/chat', {
      model,
      messages: [
        {
          role: 'system',
          content: systemMessage
            ? `${systemMessage}\n\n${jsonRule}`
            : jsonRule
        },
        { role: 'user', content: prompt }
      ],
      stream: false, // Wait for the full response instead of NDJSON token chunks
      format: 'json',
      options: {
        temperature: 0.1, // Low temperature keeps structured output more predictable
        ...generationOptions
      }
    });

    const rawResponse = response.data.message.content;
    // Use safeJsonParse because LLMs can still occasionally return malformed JSON even with format: 'json'
    const parsed = safeJsonParse(rawResponse);

    if (
      !parsed.success ||
      !parsed.data ||
      typeof parsed.data !== 'object' ||
      Array.isArray(parsed.data)
    ) {
      const error = new Error('AI returned invalid structured output. Please retry.');
      error.status = 502;
      throw error;
    }

    return parsed.data;

  } catch (error) {
    console.error('[OllamaService] generateJson:', {
      code: error.code,
      status: error.response?.status,
      message: error.message
    });

    // Re-throw errors that already have an HTTP status (like our 502 invalid JSON check)
    if (error.status) throw error;

    throw buildOllamaError(error);
  }
}
