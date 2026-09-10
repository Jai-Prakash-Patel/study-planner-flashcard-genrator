import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { getApiKey } from './storage';

// Helper to initialize the GenAI client with local key
function getGenAIClient(): GoogleGenerativeAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please set it in the Settings.');
  }
  return new GoogleGenerativeAI(apiKey);
}

const MODELS = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash-lite-preview-06-17',
];

interface GeminiError {
  message?: string;
  status?: number;
  statusCode?: number;
  response?: {
    status?: number;
  };
}

/**
 * Determine if an error is a quota / rate limit error (429).
 */
function isQuotaError(error: unknown): boolean {
  const err = error as GeminiError;
  const msg = err?.message ? String(err.message).toLowerCase() : '';
  const status = err?.status || err?.statusCode || err?.response?.status;

  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('limit: 0')
  );
}

/**
 * Determine if an error is transient (e.g. high demand, timeout, server error).
 */
function isTransientError(error: unknown): boolean {
  const err = error as GeminiError;
  const msg = err?.message ? String(err.message).toLowerCase() : '';
  const status = err?.status || err?.statusCode || err?.response?.status;
  
  if (status === 503 || status === 504 || status === 500) {
    return true;
  }
  
  if (
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('high demand') ||
    msg.includes('temporary') ||
    msg.includes('overloaded')
  ) {
    return true;
  }
  
  return false;
}

/**
 * Call Gemini API with retries (exponential backoff) and immediate model fallback on quota limits.
 */
export async function callGeminiWithRetryAndFallback<T>(
  apiCall: (modelName: string) => Promise<T>,
  maxRetriesPerModel: number = 2,
  initialDelayMs: number = 1000
): Promise<T> {
  let lastError: unknown = null;
  let hitQuotaError: unknown = null;

  for (const modelName of MODELS) {
    let delay = initialDelayMs;
    for (let attempt = 0; attempt < maxRetriesPerModel; attempt++) {
      try {
        console.log(`[Gemini client] Attempting API call with model ${modelName} (attempt ${attempt + 1}/${maxRetriesPerModel})`);
        return await apiCall(modelName);
      } catch (error) {
        lastError = error;
        console.warn(`[Gemini client] Model ${modelName} attempt ${attempt + 1} failed. Error:`, error);

        // If it's a quota / rate limit error (429), immediately switch to the next model metric rather than waiting out retries
        if (isQuotaError(error)) {
          hitQuotaError = error;
          console.warn(`[Gemini client] Quota/Rate limit exceeded for model ${modelName}. Switching to fallback model...`);
          break; // Exit retry loop for current model, proceed to next model in MODELS
        }

        if (!isTransientError(error)) {
          const err = error as GeminiError;
          const msg = err?.message ? String(err.message).toLowerCase() : '';
          const status = err?.status || err?.statusCode || err?.response?.status;
          const isModelError = status === 404 || msg.includes('404') || msg.includes('not found') || msg.includes('is not found') || msg.includes('not supported') || msg.includes('no longer available') || msg.includes('models/');
          
          if (isModelError) {
            console.warn(`[Gemini client] Model ${modelName} is not supported or no longer available. Trying next model...`);
            break; // Break the retry loop for this model, moving to next model
          }
          
          // Throw other non-transient errors (like invalid key, invalid parameters) immediately
          throw error;
        }

        // If it's the last attempt for this model, don't wait - move to fallback model
        if (attempt === maxRetriesPerModel - 1) {
          console.warn(`[Gemini client] All attempts failed for model ${modelName}. Trying fallback model if available...`);
          break;
        }

        console.log(`[Gemini client] Transient error detected. Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2;
      }
    }
  }

  // Format clean error message if any model hit quota
  const quotaErr = (hitQuotaError || (isQuotaError(lastError) ? lastError : null)) as GeminiError | null;
  if (quotaErr) {
    const retryMatch = String(quotaErr.message || '').match(/retry in ([\d.]+)(s|seconds)/i);
    let retryTime = '30 seconds';
    if (retryMatch) {
      const rawSecs = parseFloat(retryMatch[1]);
      retryTime = !isNaN(rawSecs) ? `${Math.round(rawSecs)} seconds` : `${retryMatch[1]} seconds`;
    }
    throw new Error(`Gemini API rate limit or free tier quota reached across available models. Please retry in ${retryTime} or update your API Key in Settings.`);
  }

  throw lastError || new Error('Failed to communicate with Gemini API after trying all available models.');
}

/**
 * Validate an API key by sending a simple prompt with retry and fallback.
 */
export async function validateApiKey(apiKey: string): Promise<boolean> {
  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: modelName });
      const testPrompt = 'Respond with exactly one word: OK.';
      const result = await model.generateContent(testPrompt);
      const text = result.response.text();
      return !!text;
    });
  } catch (error) {
    console.error('API Key validation failed:', error);
    throw error;
  }
}

/**
 * Generate flashcards using the Gemini API.
 */
export async function generateFlashcards(
  sourceText: string,
  topic: string,
  count: number = 10
): Promise<Array<{ question: string; answer: string; hint?: string }>> {
  const prompt = `
You are an expert academic tutor. Generate exactly ${count} high-quality study flashcards based on the provided topic and reference text.

CRITICAL FORMATTING RULES — FOLLOW EXACTLY:
1. MATH EXPRESSIONS: ALWAYS wrap every mathematical expression, variable, formula, equation, or identity inside inline code backticks. This includes single variables like \`x\`, expressions like \`(b/2)²\`, full equations like \`F = ma\`, and identities like \`sin²θ + cos²θ = 1\`. NEVER write a formula or equation without backticks.
2. MARKDOWN: Use **bold** for key terms and definitions. Use bullet lists (- item) when listing multiple steps or properties. Use plain readable text otherwise.
3. FOCUS: For math/physics/chemistry/engineering topics, prioritize core formulas, trigonometric identities, laws, derivations, and theorems essential for memorization.
4. HINT: Write a concise mnemonic or memory aid hint for every card using markdown.

EXAMPLE OF CORRECT CARD:
- question: "What is Newton's Second Law?"
- answer: "**Force equals mass times acceleration:** \`F = ma\`\nWhere \`F\` is force in Newtons, \`m\` is mass in kg, \`a\` is acceleration in m/s²."
- hint: "Think: **F**ast **M**oving **A**irplane — \`F = ma\`"

Topic: ${topic}
Reference Text/Notes:
${sourceText || 'No reference text provided. Generate high-quality study flashcards focusing on formulas, identities, and core concepts for this topic.'}
`;

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const genAI = getGenAIClient();
      const model = genAI.getGenerativeModel({ model: modelName });
      
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                question: { type: SchemaType.STRING, description: 'The question displayed on the front of the flashcard.' },
                answer: { type: SchemaType.STRING, description: 'The answer displayed on the back of the flashcard.' },
                hint: { type: SchemaType.STRING, description: 'A subtle clue or contextual helper to guide the student.' }
              },
              required: ['question', 'answer']
            }
          }
        }
      });

      const responseText = result.response.text();
      if (!responseText) {
        throw new Error('Empty response from Gemini AI.');
      }
      return JSON.parse(responseText);
    });
  } catch (error) {
    console.error('Gemini Flashcard Generation Error:', error);
    throw new Error((error as Error).message || 'Failed to generate flashcards. Please check your API key.');
  }
}

/**
 * Generate study plan schedules using the Gemini API.
 */
export interface GeneratedStudyWeek {
  week: number;
  goal: string;
  days: {
    day: number;
    topics: string[];
    durationMin: number;
    actions: string[];
  }[];
}

export async function generateStudyPlan(
  subject: string,
  difficulty: string,
  durationWeeks: number,
  dailyHours: number,
  focusTopics?: string
): Promise<GeneratedStudyWeek[]> {
  const prompt = `
You are a master academic advisor and cognitive scientist. Create a structured, highly personalized study plan for the subject: "${subject}".
Difficulty/Current Level: ${difficulty}
Duration: ${durationWeeks} weeks
Study Time: ${dailyHours} hours per day
Focus Topics or Constraints: ${focusTopics || 'Comprehensive overview of the subject.'}

Create exactly ${durationWeeks} weeks of structure. For each week, provide a central goal.
For each study day of the week (usually 5 to 7 days depending on consistency), outline specific topics, session duration in minutes (based on daily hours of ${dailyHours}h), and actionable milestones/tasks.
Make the instructions extremely actionable.
`;

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const genAI = getGenAIClient();
      const model = genAI.getGenerativeModel({ model: modelName });
      
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                week: { type: SchemaType.INTEGER, description: 'Week number (e.g., 1, 2, ...)' },
                goal: { type: SchemaType.STRING, description: 'The overarching milestone/goal for this week.' },
                days: {
                  type: SchemaType.ARRAY,
                  items: {
                    type: SchemaType.OBJECT,
                    properties: {
                      day: { type: SchemaType.INTEGER, description: 'Day of the week (1 to 7).' },
                      topics: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description: 'Specific subtopics to cover on this day.'
                      },
                      durationMin: { type: SchemaType.INTEGER, description: 'Total study duration in minutes.' },
                      actions: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description: 'Action items like "Read page X", "Write custom summary", "Attempt 10 practice questions".'
                      }
                    },
                    required: ['day', 'topics', 'durationMin', 'actions']
                  }
                }
              },
              required: ['week', 'goal', 'days']
            }
          }
        }
      });

      const responseText = result.response.text();
      if (!responseText) {
        throw new Error('Empty response from Gemini AI.');
      }
      return JSON.parse(responseText);
    });
  } catch (error) {
    console.error('Gemini Study Plan Generation Error:', error);
    throw new Error((error as Error).message || 'Failed to generate study plan. Please check your API key.');
  }
}

/**
 * Ask a question to the Study Buddy chat assistant.
 */
export async function askStudyBuddy(
  message: string,
  history: Array<{ role: 'user' | 'model'; parts: string }>,
  context?: string
): Promise<string> {
  const systemInstruction = `
You are a warm, helpful, and extremely smart AI Study Buddy named "Zen". Your purpose is to help the student succeed.
Explain academic concepts in simple, clear terms, give encouragement, or generate mini-quizzes upon request.
${context ? `Use the following context to answer questions if relevant: \n${context}` : ''}
Keep your answers engaging, well-formatted (use bullet points or bold text), and clear. Do not write extremely long paragraphs.
`;

  // Gemini's startChat API requires the first message in the history to have the 'user' role.
  // If the initial greeting or system welcome is a 'model' message, we skip it.
  const firstUserIdx = history.findIndex(h => h.role === 'user');
  const validHistory = firstUserIdx !== -1 ? history.slice(firstUserIdx) : [];

  const formattedHistory = validHistory.map(h => ({
    role: h.role,
    parts: [{ text: h.parts }]
  }));

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const genAI = getGenAIClient();
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemInstruction.trim()
      });

      const chat = model.startChat({
        history: formattedHistory,
      });

      const result = await chat.sendMessage(message);
      return result.response.text();
    });
  } catch (error) {
    console.error('Gemini Chat Error:', error);
    throw new Error((error as Error).message || 'Failed to send message. Please check your API key.');
  }
}
