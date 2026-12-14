import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import * as notificationsRepo from '../repositories/notificationsRepo.js';

const router = express.Router();

// Current user's notifications (newest first) plus unread count.
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      notificationsRepo.listForUser(req.user.userId),
      notificationsRepo.countUnread(req.user.userId)
    ]);
    return res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

// Mark one of the current user's notifications as read.
router.put('/:id/read', authenticateToken, async (req, res, next) => {
  try {
    const notification = await notificationsRepo.markRead(req.params.id, req.user.userId);
    if (!notification) {
      return res.status(404).json({
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found for the current user.'
      });
    }
    return res.json({ message: 'Notification marked as read.', notification });
  } catch (err) {
    next(err);
  }
});

export default router;
