import { Board } from '../models/Board.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { demoStore } from '../config/demoStore.js';

const isDemo = () => process.env.DEMO_MODE === 'true';

export const createBoard = async (req, res, next) => {
  try {
    const { workspaceId, title } = req.body;
    if (!workspaceId || !title) return res.status(400).json({ message: 'Workspace ID and Title are required' });
    if (isDemo()) {
      const board = demoStore.createBoard({ workspaceId, title, authorId: req.user.userId });
      return res.status(201).json({ message: 'Design board created successfully', board });
    }
    const board = new Board({ workspaceId, title, authorId: req.user.userId, objects: [] });
    await board.save();
    await new ActivityLog({ workspaceId, actorId: req.user.userId, action: 'board_created', target: board.title, metadata: { boardId: board._id } }).save();
    res.status(201).json({ message: 'Design board created successfully', board });
  } catch (error) { next(error); }
};

export const getWorkspaceBoards = async (req, res, next) => {
  try {
    const workspaceId = req.query.workspaceId || req.params.workspaceId;
    if (!workspaceId) return res.status(400).json({ message: 'Workspace ID is required' });
    if (isDemo()) return res.status(200).json(demoStore.listBoards(workspaceId));
    const boards = await Board.find({ workspaceId }).sort({ createdAt: -1 }).populate('authorId', 'name email avatar');
    res.status(200).json(boards);
  } catch (error) { next(error); }
};

export const getBoardDetails = async (req, res, next) => {
  try {
    if (isDemo()) {
      const board = demoStore.findBoardById(req.params.id);
      if (!board) return res.status(404).json({ message: 'Design board not found' });
      return res.status(200).json(board);
    }
    const board = await Board.findById(req.params.id).populate('authorId', 'name email avatar');
    if (!board) return res.status(404).json({ message: 'Design board not found' });
    res.status(200).json(board);
  } catch (error) { next(error); }
};

export const updateBoard = async (req, res, next) => {
  try {
    const { title, objects } = req.body;
    if (isDemo()) {
      const board = demoStore.findBoardById(req.params.id);
      if (!board) return res.status(404).json({ message: 'Design board not found' });
      if (title) board.title = title;
      if (objects) { board.objects = objects; board.version = (board.version || 1) + 1; }
      demoStore.saveBoard(board);
      return res.status(200).json({ message: 'Design board updated successfully', board });
    }
    const board = await Board.findById(req.params.id);
    if (!board) return res.status(404).json({ message: 'Design board not found' });
    if (title) board.title = title;
    if (objects) { board.objects = objects; board.version += 1; }
    await board.save();
    res.status(200).json({ message: 'Design board updated successfully', board });
  } catch (error) { next(error); }
};

export const deleteBoard = async (req, res, next) => {
  try {
    if (isDemo()) {
      demoStore.deleteBoard(req.params.id);
      return res.status(200).json({ message: 'Design board deleted (Demo mode)' });
    }
    const board = await Board.findById(req.params.id);
    if (!board) return res.status(404).json({ message: 'Design board not found' });
    await Board.findByIdAndDelete(req.params.id);
    await new ActivityLog({ workspaceId: board.workspaceId, actorId: req.user.userId, action: 'board_deleted', target: board.title }).save();
    res.status(200).json({ message: 'Design board deleted successfully' });
  } catch (error) { next(error); }
};
