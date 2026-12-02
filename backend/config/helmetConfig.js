import helmet from 'helmet';

const helmetConfig = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export default helmetConfig;
