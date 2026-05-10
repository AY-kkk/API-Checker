import express from 'express';
import cors from 'cors';
import { parseAndFixCurl } from './parser';
import { executeRequest } from './executor';
import { analyzeResponse } from './schemaGenerator';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Support large JSON payloads
app.use(express.text({ limit: '10mb' })); // Support raw string/curl inputs

// --- API Endpoints ---

/**
 * POST /api/analyze
 * Body: { curl: "..." }
 * 
 * Takes a potentially broken cURL string, fixes it, executes it, 
 * and returns the full analysis (fixed curl, response data, schema, assertions).
 */
app.post('/api/analyze', async (req, res) => {
  try {
    const { curl } = req.body;
    
    if (!curl || typeof curl !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "curl" in request body.' });
    }

    // Step 1: Parse and Fix
    const parseResult = parseAndFixCurl(curl);
    
    if (!parseResult.requestOptions.url) {
      return res.status(400).json({ 
        error: 'Failed to extract URL from the provided cURL.',
        diagnostics: parseResult.diagnostics 
      });
    }

    // Step 2: Execute Request
    const execResult = await executeRequest(parseResult.requestOptions);

    // Step 3: Analyze Response
    let analysis = null;
    if (execResult.data) {
       analysis = analyzeResponse(execResult.data);
    }

    // Return aggregated results
    return res.json({
      success: true,
      parse: {
        isValidOriginal: parseResult.isValid,
        fixedCurl: parseResult.fixedCurl,
        diagnostics: parseResult.diagnostics,
      },
      execution: {
        success: execResult.success,
        statusCode: execResult.statusCode,
        durationMs: execResult.durationMs,
        error: execResult.error,
        headers: execResult.headers,
      },
      analysis: analysis ? {
        schema: analysis.schema,
        assertions: analysis.assertions,
        // Optional: only return a snippet of the data if it's too large, 
        // but for MVP returning full data is fine.
        responseData: analysis.cleanedData 
      } : null
    });

  } catch (error: any) {
    console.error('API Error:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Internal server error during analysis.',
      details: error.message
    });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`API Checker Backend running on http://localhost:${PORT}`);
  console.log(`Test endpoint: POST http://localhost:${PORT}/api/analyze`);
});
