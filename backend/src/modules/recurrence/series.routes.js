import { Router } from 'express';
import { parseId } from '../schedules/schedules.validate.js';
import { removeSeries } from './series.service.js';

// requireAuth는 app.js에서 이 라우터 앞에 연결한다
export const seriesRouter = Router();

// FR-19, BR-27, AD-05, NFR-07
seriesRouter.delete('/:id', async (req, res) => {
  await removeSeries(req.userId, parseId(req.params.id));
  res.status(204).end();
});
