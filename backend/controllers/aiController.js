import { env } from 'node:process';
import { GoogleGenAI } from '@google/genai';
import logger from '../config/logger.js';

export async function summarizeTask(req, res, next) {
  const prompt = req.body?.prompt;

  if (typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400);
    return next(new Error('Task description is required.'));
  }

  const sanitizedPrompt = prompt.normalize('NFC').trim();

  if (!sanitizedPrompt) {
    res.status(400);
    return next(new Error('Task description is required.'));
  }

  if (sanitizedPrompt.length > 5000) {
    res.status(413);
    return next(new Error('Task description must be 5,000 characters or fewer.'));
  }

  if (!env.GEMINI_API_KEY) {
    res.status(503);
    return next(new Error('Gemini is not configured. Set GEMINI_API_KEY on the backend.'));
  }

  const summaryPrompt = `You are an AI task summarizer.

Summarize the following task description in 2 to 3 sentences.
Keep only the important points, use simple and clear English, do not add any new information, and return only the summary.

Task Description:
${sanitizedPrompt}`;

  try {
    const ai =
      req.app.locals.geminiClient ||
      new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: summaryPrompt,
    });

    if (!response.text?.trim()) {
      throw new Error('Gemini returned an empty summary.');
    }

    return res.status(200).json({
      success: true,
      response: response.text.trim(),
    });
  } catch (error) {
    logger.error('Gemini Error:', error);
    res.status(502);
    return next(new Error('Failed to generate task summary.'));
  }
}
