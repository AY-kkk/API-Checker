export function cleanResponseData(data: any): any {
  if (typeof data !== 'string') {
    return data;
  }

  // Try to parse as plain JSON first
  try {
    return JSON.parse(data);
  } catch (e) {
    // Not a plain JSON string, continue to check for SSE
  }

  // Check for Server-Sent Events (SSE) format
  const lines = data.split('\n');
  const sseDataBlocks = lines
    .map(line => line.trim())
    .filter(line => line.startsWith('data:'))
    .map(line => line.replace(/^data:\s*/, '').trim());

  if (sseDataBlocks.length > 0) {
    const parsedBlocks: any[] = [];
    for (const block of sseDataBlocks) {
      if (block === '[DONE]') {
        continue;
      }
      try {
        parsedBlocks.push(JSON.parse(block));
      } catch (e) {
        // Skip unparseable blocks
      }
    }
    
    if (parsedBlocks.length > 0) {
      return parsedBlocks;
    }
  }

  // If we couldn't extract anything structured, return the original string
  return data;
}
