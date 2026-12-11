import { Message } from '../models/Message.js';
import { Notification } from '../models/Notification.js';
import { demoStore } from '../config/demoStore.js';

const isDemo = () => process.env.DEMO_MODE === 'true';

export const postMessage = async (req, res, next) => {
  try {
    const { workspaceId, channelId, text, attachments } = req.body;
    if (!workspaceId || !channelId || !text) return res.status(400).json({ message: 'Workspace ID, Channel ID, and text are required' });
    if (isDemo()) {
      const msg = demoStore.postMessage({ workspaceId, channelId, authorId: req.user.userId, text, attachments: attachments || [] });
      return res.status(201).json({ ...msg, authorId: { _id: req.user.userId, name: req.user.name, email: req.user.email, avatar: '' } });
    }
    const message = new Message({ workspaceId, channelId, authorId: req.user.userId, text, attachments: attachments || [] });
    await message.save();
    const populatedMessage = await Message.findById(message._id).populate('authorId', 'name email avatar');
    res.status(201).json(populatedMessage);
  } catch (error) { next(error); }
};

export const getMessages = async (req, res, next) => {
  try {
    const { workspaceId, channelId } = req.query;
    if (!workspaceId || !channelId) return res.status(400).json({ message: 'Workspace ID and Channel ID are required' });
    if (isDemo()) return res.status(200).json(demoStore.getMessages(workspaceId, channelId));
    const messages = await Message.find({ workspaceId, channelId }).sort({ createdAt: 1 }).limit(100).populate('authorId', 'name email avatar');
    res.status(200).json(messages);
  } catch (error) { next(error); }
};

export const getNotifications = async (req, res, next) => {
  try {
    // In Demo mode: no real notifications — return empty array
    if (isDemo()) return res.status(200).json([]);
    const notifications = await Notification.find({ userId: req.user.userId }).sort({ createdAt: -1 }).limit(50);
    res.status(200).json(notifications);
  } catch (error) { next(error); }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Notification marked as read (Demo mode)' });
    const { id } = req.params;
    if (id === 'all') {
      await Notification.updateMany({ userId: req.user.userId, read: false }, { read: true });
      return res.status(200).json({ message: 'All notifications marked as read' });
    }
    const notification = await Notification.findOneAndUpdate({ _id: id, userId: req.user.userId }, { read: true }, { new: true });
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    res.status(200).json({ message: 'Notification marked as read', notification });
  } catch (error) { next(error); }
};
