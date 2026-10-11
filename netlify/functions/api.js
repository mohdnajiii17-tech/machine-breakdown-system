import serverless from 'serverless-http';
import app from '../../backend/app.js';

const serverlessHandler = serverless(app);

// Netlify may invoke the function with the rewritten path
// (/.netlify/functions/api/...) instead of the original request path (/api/...).
// Normalise both cases so the Express routes mounted under /api always match.
export const handler = (event, context) => {
  if (event && typeof event.path === 'string' && event.path.startsWith('/.netlify/functions/')) {
    const rest = event.path.replace(/^\/\.netlify\/functions\/[^/]+/, '');
    event.path = `/api${rest}`;
  }
  return serverlessHandler(event, context);
};
