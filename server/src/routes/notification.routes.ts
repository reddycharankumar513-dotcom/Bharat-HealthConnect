import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/notifications - User's database-backed notifications with category & language localization
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const category = String(req.query.category || 'all').trim().toLowerCase();
    const unreadOnly = req.query.unreadOnly === 'true';
    const lang = ['en', 'hi', 'te'].includes(String(req.query.lang || '')) ? String(req.query.lang) : 'en';
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));

    const allUserNotifs = await db.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const unreadCount = allUserNotifs.filter((n: any) => !n.read).length;

    const filtered = allUserNotifs
      .filter((n: any) => (category === 'all' ? true : String(n.category || '').toLowerCase() === category))
      .filter((n: any) => (unreadOnly ? !n.read : true))
      .slice(0, limit)
      .map((n: any) => {
        let localizedTitle = n.title;
        let localizedMessage = n.message;
        if (n.translationsJson && lang !== 'en') {
          try {
            const parsed = JSON.parse(n.translationsJson);
            if (parsed?.[lang]?.title) localizedTitle = parsed[lang].title;
            if (parsed?.[lang]?.message) localizedMessage = parsed[lang].message;
          } catch {
            // keep default title/message
          }
        }
        return {
          id: n.id,
          userId: n.userId,
          title: localizedTitle,
          message: localizedMessage,
          category: n.category || 'system',
          actionUrl: n.actionUrl || '/notifications',
          read: Boolean(n.read),
          timestamp: new Date(n.createdAt).toLocaleString('en-IN'),
          createdAt: n.createdAt,
        };
      });

    res.json({
      success: true,
      total: filtered.length,
      unreadCount,
      notifications: filtered,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch notifications.');
  }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const resCount = await db.notification.updateMany({
      where: { userId: req.user!.id, read: false },
      data: { read: true },
    });
    res.json({ success: true, updatedCount: resCount.count ?? 0 });
  } catch (err) {
    sendRouteError(res, err, 'Failed to mark notifications as read.');
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existing = await db.notification.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Notification not found.' });
      return;
    }
    if (existing.userId !== req.user!.id && req.user!.role !== 'CENTRAL_ADMIN') {
      res.status(403).json({ success: false, message: 'Forbidden: Cannot modify another user’s notification.' });
      return;
    }
    const updated = await db.notification.update({
      where: { id: existing.id },
      data: { read: true },
    });
    res.json({ success: true, notification: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to update notification.');
  }
});

export default router;
