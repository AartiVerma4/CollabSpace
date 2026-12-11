import { Workspace } from '../models/Workspace.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { User } from '../models/User.js';
import { emailService } from '../services/emailService.js';
import { ROLES } from '../config/constants.js';
import { demoStore } from '../config/demoStore.js';
import crypto from 'crypto';
import { Invitation } from '../models/Invitation.js';

const isDemo = () => process.env.DEMO_MODE === 'true';

export const listUserWorkspaces = async (req, res, next) => {
  try {
    if (isDemo()) {
      return res.status(200).json(demoStore.listWorkspacesForUser(req.user.userId));
    }
    const userId = req.user.userId;
    const workspaces = await Workspace.find({
      $or: [{ ownerId: userId }, { 'members.userId': userId }]
    }).populate('ownerId', 'name email avatar').populate('members.userId', 'name email avatar');
    res.status(200).json(workspaces);
  } catch (error) { next(error); }
};

export const createWorkspace = async (req, res, next) => {
  try {
    const { name, slug, description, logo } = req.body;
    const userId = req.user.userId;
    if (!name || !slug) return res.status(400).json({ message: 'Workspace name and slug are required' });

    if (isDemo()) {
      const ws = demoStore.createWorkspace({ name, slug, description: description || '', logo: logo || '', ownerId: userId, members: [{ userId, role: ROLES.OWNER }] });
      return res.status(201).json({ message: 'Workspace created successfully', workspace: ws });
    }

    const existingWorkspace = await Workspace.findOne({ slug });
    if (existingWorkspace) return res.status(400).json({ message: 'Slug already taken.' });

    const workspace = new Workspace({ name, slug, description: description || '', logo: logo || '', ownerId: userId, members: [{ userId, role: ROLES.OWNER }] });
    await workspace.save();
    await new ActivityLog({ workspaceId: workspace._id, actorId: userId, action: 'workspace_created', target: workspace.name }).save();
    res.status(201).json({ message: 'Workspace created successfully', workspace });
  } catch (error) { next(error); }
};

export const getWorkspaceDetails = async (req, res, next) => {
  try {
    if (isDemo()) {
      const ws = demoStore.findWorkspaceById(req.params.id);
      if (!ws) return res.status(404).json({ message: 'Workspace not found' });
      return res.status(200).json(ws);
    }
    const workspace = await Workspace.findById(req.params.id).populate('ownerId', 'name email avatar').populate('members.userId', 'name email avatar');
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    res.status(200).json(workspace);
  } catch (error) { next(error); }
};

export const updateWorkspace = async (req, res, next) => {
  try {
    if (isDemo()) {
      const ws = demoStore.findWorkspaceById(req.params.id);
      if (!ws) return res.status(404).json({ message: 'Workspace not found' });
      const { name, description, logo } = req.body;
      if (name) ws.name = name;
      if (description !== undefined) ws.description = description;
      if (logo !== undefined) ws.logo = logo;
      return res.status(200).json({ message: 'Workspace updated', workspace: ws });
    }
    const { name, description, logo } = req.body;
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    if (name) workspace.name = name;
    if (description !== undefined) workspace.description = description;
    if (logo !== undefined) workspace.logo = logo;
    await workspace.save();
    await new ActivityLog({ workspaceId: workspace._id, actorId: req.user.userId, action: 'workspace_updated', target: workspace.name }).save();
    res.status(200).json({ message: 'Workspace updated successfully', workspace });
  } catch (error) { next(error); }
};

export const deleteWorkspace = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Workspace deleted (Demo mode)' });
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    if (workspace.ownerId.toString() !== req.user.userId) return res.status(403).json({ message: 'Only the Workspace Owner can perform this action' });
    await Workspace.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Workspace deleted successfully' });
  } catch (error) { next(error); }
};

export const inviteMember = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Invitation sent (Demo mode — email not delivered)', token: 'demo-token' });
    const { email, role } = req.body;
    if (!email || !role) return res.status(400).json({ message: 'Email and role are required' });
    if (!Object.values(ROLES).includes(role)) return res.status(400).json({ message: `Invalid role.` });
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    const token = crypto.randomBytes(32).toString('hex');
    const invitation = new Invitation({ workspaceId: req.params.id, email: email.toLowerCase(), role, token });
    await invitation.save();
    const inviteLink = `${process.env.CLIENT_URL || 'http://localhost:5173'}/accept-invite?token=${token}`;
    await emailService.sendWorkspaceInviteEmail(email, req.user.name, workspace.name, inviteLink, role);
    res.status(200).json({ message: 'Invitation sent', token });
  } catch (error) { next(error); }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Invitation accepted (Demo mode)', workspaceId: 'demo' });
    const { token } = req.body;
    if (!token) return res.status(400).json({ message: 'Invitation token is required' });
    const invite = await Invitation.findOne({ token });
    if (!invite || invite.expiresAt < Date.now()) return res.status(400).json({ message: 'Invalid or expired invitation token' });
    const user = await User.findById(req.user.userId);
    if (!user || user.email !== invite.email) return res.status(403).json({ message: 'Invite email mismatch' });
    const workspace = await Workspace.findById(invite.workspaceId);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    const isMember = workspace.members.some(m => m.userId.toString() === user._id.toString());
    if (!isMember) { workspace.members.push({ userId: user._id, role: invite.role }); await workspace.save(); }
    await Invitation.findByIdAndDelete(invite._id);
    res.status(200).json({ message: 'Invitation accepted', workspaceId: workspace._id });
  } catch (error) { next(error); }
};

export const updateMemberRole = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Role updated (Demo mode)' });
    const { id: workspaceId, userId } = req.params;
    const { role } = req.body;
    if (!role || !Object.values(ROLES).includes(role)) return res.status(400).json({ message: 'Valid role is required' });
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    const member = workspace.members.find(m => m.userId.toString() === userId);
    if (!member) return res.status(404).json({ message: 'User is not a member' });
    member.role = role;
    await workspace.save();
    res.status(200).json({ message: 'Member role updated', workspace });
  } catch (error) { next(error); }
};

export const removeMember = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json({ message: 'Member removed (Demo mode)' });
    const { id: workspaceId, userId } = req.params;
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ message: 'Workspace not found' });
    if (workspace.ownerId.toString() === userId) return res.status(400).json({ message: 'The workspace owner cannot be removed' });
    workspace.members = workspace.members.filter(m => m.userId.toString() !== userId);
    await workspace.save();
    res.status(200).json({ message: 'Member removed successfully' });
  } catch (error) { next(error); }
};

export const getActivityFeed = async (req, res, next) => {
  try {
    if (isDemo()) return res.status(200).json([]);
    const logs = await ActivityLog.find({ workspaceId: req.params.id }).sort({ createdAt: -1 }).populate('actorId', 'name email avatar');
    res.status(200).json(logs);
  } catch (error) { next(error); }
};
