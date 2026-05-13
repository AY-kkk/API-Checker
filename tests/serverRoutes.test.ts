import request from 'supertest';
import app from '../src/app';

jest.mock('../src/executor', () => ({
  executeRequest: jest.fn().mockResolvedValue({
    success: true,
    statusCode: 200,
    durationMs: 50,
    headers: { 'content-type': 'application/json' },
    data: { message: 'success' },
    error: undefined,
  }),
}));

describe('Server API Routes', () => {

  describe('POST /api/inspect', () => {
    it('should return 400 if curl is missing', async () => {
      const response = await request(app).post('/api/inspect').send({});
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing or invalid "curl"');
    });

    it('should return inspection results for valid curl', async () => {
      const curl = `curl -X GET "https://api.example.com/test"`;
      const response = await request(app).post('/api/inspect').send({ curl });
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.inspection).toBeDefined();
    });

    it('should return 400 for invalid templateId', async () => {
      const curl = `curl -X GET "https://api.example.com"`;
      const response = await request(app)
        .post('/api/inspect')
        .send({ curl, templateId: 'invalid-template' });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid templateId');
    });
  });

  describe('POST /api/analyze', () => {
    it('should return 400 if curl is missing', async () => {
      const response = await request(app).post('/api/analyze').send({});
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing or invalid "curl"');
    });

    it('should analyze curl and return execution results', async () => {
      const curl = `curl -X GET "https://api.example.com/data"`;
      const response = await request(app).post('/api/analyze').send({ curl });
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.execution.success).toBe(true);
      expect(response.body.execution.statusCode).toBe(200);
      expect(response.body.analysis).toBeDefined();
      expect(response.body.analysis.schema).toBeDefined();
    });
  });

  describe('GET /api/history/tree', () => {
    it('should return history tree', async () => {
      const response = await request(app).get('/api/history/tree');
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.history).toBeDefined();
    });
  });
});
