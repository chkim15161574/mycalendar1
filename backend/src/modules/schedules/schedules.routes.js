import { Router } from 'express';
import { logEvent } from '../../lib/log.js';
import {
  createSchedule,
  deleteSchedule,
  editSchedule,
  getSchedule,
  listSchedules,
  setCompletion,
} from './schedules.service.js';
import {
  parseId,
  validateCompletionBody,
  validateListQuery,
  validateScheduleBody,
} from './schedules.validate.js';

// requireAuth는 app.js에서 이 라우터 앞에 연결한다
export const schedulesRouter = Router();

// FR-08, FR-17, FR-18, BR-06~09, BR-22~25
schedulesRouter.post('/', async (req, res) => {
  const input = validateScheduleBody(req.body, { allowRecurrence: true });
  res.status(201).json(await createSchedule(req.userId, input));
});

// FR-12, FR-13, PP-01, NFR-03
schedulesRouter.get('/', async (req, res) => {
  let query;
  try {
    query = validateListQuery(req.query);
  } catch (err) {
    logEvent('warn', 'schedule_list_rejected', { userId: req.userId, reason: 'validation_failed' });
    throw err;
  }
  res.json(await listSchedules(req.userId, query));
});

// FR-09, PP-13, NFR-07
schedulesRouter.get('/:id', async (req, res) => {
  res.json(await getSchedule(req.userId, parseId(req.params.id)));
});

// FR-09, BR-26: recurrence 키는 검증에서 400
schedulesRouter.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  res.json(await editSchedule(req.userId, id, validateScheduleBody(req.body)));
});

// FR-10, FR-19, BR-16, BR-27
schedulesRouter.delete('/:id', async (req, res) => {
  await deleteSchedule(req.userId, parseId(req.params.id));
  res.status(204).end();
});

// FR-11, FR-19, BR-14, BR-15, BR-26: 잘못된 id는 본문 검증보다 먼저 404
schedulesRouter.patch('/:id/completion', async (req, res) => {
  const id = parseId(req.params.id);
  res.json(await setCompletion(req.userId, id, validateCompletionBody(req.body)));
});
