/**
 * demoStore.js — In-memory data store for DEMO mode.
 * Used when MongoDB Atlas is unreachable (network/firewall issues).
 * Data is lost on server restart; this is for local development only.
 */
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const newId = () => crypto.randomBytes(12).toString('hex');

// ── Collections ───────────────────────────────────────────────────────────────
const users = new Map(); // email -> userObject
const workspaces = new Map();
const documents = new Map();
const docVersions = new Map(); // docId -> []
const comments = new Map(); // docId -> []
const boards = new Map();
const messages = new Map(); // `${wsId}:${channelId}` -> []

const populateAuthor = (userId) => {
  if (!userId) return null;
  for (const u of users.values()) {
    if (u._id === userId) {
      return { _id: u._id, name: u.name, email: u.email, avatar: u.avatar || '' };
    }
  }
  return { _id: userId, name: 'Demo User', email: 'demo@collabspace.dev', avatar: '' };
};

const seedWorkspaceStarterContent = (wsId, userId) => {
  const docId = newId();
  const initialContent = '<h1>Welcome to CollabSpace 🚀</h1><p>This is a demo document. Start editing!</p>';
  documents.set(docId, {
    _id: docId,
    workspaceId: wsId,
    title: 'Welcome to CollabSpace',
    folder: '',
    authorId: userId,
    content: initialContent,
    version: 1,
    isDeleted: false,
    shareIsActive: false,
    shareToken: null,
    sharePermission: 'Viewer',
    shareExpiresAt: null,
    shareCreatedAt: null,
    lastSavedAt: new Date(),
    createdAt: new Date(),
  });
  docVersions.set(docId, [
    { _id: newId(), documentId: docId, content: initialContent, authorId: userId, version: 1, createdAt: new Date() }
  ]);

  const boardId = newId();
  boards.set(boardId, {
    _id: boardId,
    workspaceId: wsId,
    title: 'Design Board',
    authorId: userId,
    objects: [],
    version: 1,
    createdAt: new Date(),
  });
};

const seedDemoUser = async () => {
  const hash = await bcrypt.hash('Demo1234!', 12);
  const id = newId();
  const wsId = newId();
  users.set('demo@collabspace.dev', {
    _id: id,
    id,
    name: 'Demo User',
    email: 'demo@collabspace.dev',
    passwordHash: hash,
    avatar: '',
    googleId: null,
    createdAt: new Date(),
  });

  workspaces.set(wsId, {
    _id: wsId,
    name: 'Demo Workspace',
    slug: 'demo',
    description: 'Your default workspace (Demo Mode)',
    logo: '',
    ownerId: id,
    members: [{ userId: id, role: 'Owner' }],
    createdAt: new Date(),
  });

  seedWorkspaceStarterContent(wsId, id);
};

seedDemoUser();

export const demoStore = {
  // ── Users ──────────────────────────────────────────────────────────────────
  findByEmail: (email) => users.get(email.toLowerCase()) || null,
  findById: (id) => {
    for (const u of users.values()) if (u._id === id) return u;
    return null;
  },
  createUser: async ({ name, email, password, googleId, avatar }) => {
    const id = newId();
    const passwordHash = password ? await bcrypt.hash(password, 12) : null;
    const user = {
      _id: id,
      id,
      name,
      email: email.toLowerCase(),
      passwordHash,
      avatar: avatar || '',
      googleId: googleId || null,
      createdAt: new Date(),
    };
    users.set(email.toLowerCase(), user);

    // Auto-create a workspace with starter doc + board for new users
    const wsId = newId();
    workspaces.set(wsId, {
      _id: wsId,
      name: `${name}'s Workspace`,
      slug: name.toLowerCase().replace(/\s+/g, '-') + '-' + wsId.slice(0, 4),
      description: '',
      logo: '',
      ownerId: id,
      members: [{ userId: id, role: 'Owner' }],
      createdAt: new Date(),
    });
    seedWorkspaceStarterContent(wsId, id);
    return user;
  },
  comparePassword: async (user, plain) => {
    if (!user.passwordHash) return false;
    return bcrypt.compare(plain, user.passwordHash);
  },
  update: (user, fields) => {
    Object.assign(user, fields);
    users.set(user.email, user);
    return user;
  },

  // ── Workspaces ─────────────────────────────────────────────────────────────
  listWorkspacesForUser: (userId) =>
    [...workspaces.values()]
      .filter((ws) => ws.ownerId === userId || ws.members.some((m) => (m.userId?._id || m.userId) === userId))
      .map((ws) => ({
        ...ws,
        ownerId: populateAuthor(ws.ownerId),
        members: ws.members.map((m) => ({
          ...m,
          userId: populateAuthor(m.userId?._id || m.userId),
        })),
      })),
  createWorkspace: (data) => {
    const ws = { _id: newId(), ...data, createdAt: new Date() };
    workspaces.set(ws._id, ws);
    return ws;
  },
  findWorkspaceById: (id) => {
    const ws = workspaces.get(id);
    if (!ws) return null;
    return {
      ...ws,
      ownerId: populateAuthor(ws.ownerId),
      members: ws.members.map((m) => ({
        ...m,
        userId: populateAuthor(m.userId?._id || m.userId),
      })),
    };
  },

  // ── Documents ──────────────────────────────────────────────────────────────
  listDocuments: (workspaceId) =>
    [...documents.values()]
      .filter((d) => d.workspaceId === workspaceId && !d.isDeleted)
      .sort((a, b) => new Date(b.lastSavedAt).getTime() - new Date(a.lastSavedAt).getTime())
      .map((d) => ({ ...d, authorId: populateAuthor(d.authorId) })),
  createDocument: (data) => {
    const doc = {
      _id: newId(),
      version: 1,
      isDeleted: false,
      shareIsActive: false,
      shareToken: null,
      sharePermission: 'Viewer',
      shareExpiresAt: null,
      shareCreatedAt: null,
      lastSavedAt: new Date(),
      createdAt: new Date(),
      ...data,
    };
    documents.set(doc._id, doc);
    docVersions.set(doc._id, [
      { _id: newId(), documentId: doc._id, content: doc.content, authorId: doc.authorId, version: 1, createdAt: new Date() }
    ]);
    return doc;
  },
  findDocumentById: (id) => {
    const doc = documents.get(id);
    if (!doc) return null;
    return { ...doc, authorId: populateAuthor(doc.authorId) };
  },
  findRawDocumentById: (id) => documents.get(id) || null,
  saveDocument: (doc, authorId) => {
    const existing = documents.get(doc._id) || {};
    const merged = { ...existing, ...doc, authorId: typeof doc.authorId === 'object' ? doc.authorId?._id : (doc.authorId || existing.authorId) };
    documents.set(merged._id, merged);
    if (authorId) {
      const list = docVersions.get(merged._id) || [];
      list.unshift({ _id: newId(), documentId: merged._id, content: merged.content, authorId, version: merged.version, createdAt: new Date() });
      docVersions.set(merged._id, list);
    }
    return { ...merged, authorId: populateAuthor(merged.authorId) };
  },
  listDocVersions: (docId) =>
    (docVersions.get(docId) || []).map((v) => ({ ...v, authorId: populateAuthor(v.authorId) })),
  findDocVersionById: (docId, versionId) =>
    (docVersions.get(docId) || []).find((v) => v._id === versionId) || null,

  // ── Comments ───────────────────────────────────────────────────────────────
  getComments: (docId) =>
    (comments.get(docId) || []).map((c) => ({
      ...c,
      authorId: populateAuthor(c.authorId),
      replies: (c.replies || []).map((r) => ({ ...r, authorId: populateAuthor(r.authorId) })),
    })),
  addComment: (docId, { authorId, text, anchorRange }) => {
    const comment = {
      _id: newId(),
      documentId: docId,
      authorId: authorId || null,
      text,
      anchorRange: anchorRange || null,
      resolved: false,
      replies: [],
      createdAt: new Date(),
    };
    const list = comments.get(docId) || [];
    list.push(comment);
    comments.set(docId, list);
    return { ...comment, authorId: populateAuthor(comment.authorId) };
  },
  findCommentById: (docId, commentId) =>
    (comments.get(docId) || []).find((c) => c._id === commentId) || null,

  // ── Boards ─────────────────────────────────────────────────────────────────
  listBoards: (workspaceId) =>
    [...boards.values()]
      .filter((b) => b.workspaceId === workspaceId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((b) => ({ ...b, authorId: populateAuthor(b.authorId) })),
  createBoard: (data) => {
    const board = { _id: newId(), objects: [], version: 1, createdAt: new Date(), ...data };
    boards.set(board._id, board);
    return board;
  },
  findBoardById: (id) => {
    const b = boards.get(id);
    if (!b) return null;
    return { ...b, authorId: populateAuthor(b.authorId) };
  },
  saveBoard: (board) => {
    const existing = boards.get(board._id) || {};
    const merged = { ...existing, ...board, authorId: typeof board.authorId === 'object' ? board.authorId?._id : (board.authorId || existing.authorId) };
    boards.set(merged._id, merged);
    return { ...merged, authorId: populateAuthor(merged.authorId) };
  },
  deleteBoard: (id) => boards.delete(id),

  // ── Messages ───────────────────────────────────────────────────────────────
  getMessages: (workspaceId, channelId) => {
    const key = `${workspaceId}:${channelId}`;
    return (messages.get(key) || []).map((m) => ({
      ...m,
      authorId: populateAuthor(m.authorId),
    }));
  },
  postMessage: (data) => {
    const key = `${data.workspaceId}:${data.channelId}`;
    const msg = { _id: newId(), ...data, reactions: [], createdAt: new Date() };
    if (!messages.has(key)) messages.set(key, []);
    messages.get(key).push(msg);
    return msg;
  },
};
