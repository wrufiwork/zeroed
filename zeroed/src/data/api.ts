// The one place screens import writes from. With Supabase keys set
// (.env.local) every call goes to the server; without them the app runs on
// the device in demo mode. Same names and inputs either way.
import * as local from './local';
import * as remote from './remote/api';
import { isRemote } from './remote/client';

export { ApiError, type ExpenseInput } from './local';
export { isRemote };

export const signInDemo = isRemote ? remote.signInDemo : local.signInDemo;
export const signUp = isRemote ? remote.signUp : local.signUp;
export const signIn = isRemote ? remote.signIn : local.signIn;
export const signOut = isRemote ? remote.signOut : (_everywhere?: boolean) => local.signOut();
export const requestPasswordReset = isRemote ? remote.requestPasswordReset : local.requestPasswordReset;
export const updateProfile = isRemote ? remote.updateProfile : local.updateProfile;
export const setTheme = isRemote ? remote.setTheme : local.setTheme;
export const markActivityRead = isRemote ? remote.markActivityRead : local.markActivityRead;
export const deleteAccount = isRemote ? remote.deleteAccount : local.deleteAccount;
export const resetDemo = isRemote ? remote.resetDemo : local.resetDemo;
export const addFriend = isRemote ? remote.addFriend : local.addFriend;
export const createGroup = isRemote ? remote.createGroup : local.createGroup;
export const updateGroup = isRemote ? remote.updateGroup : local.updateGroup;
export const addMember = isRemote ? remote.addMember : local.addMember;
export const removeMember = isRemote ? remote.removeMember : local.removeMember;
export const deleteGroup = isRemote ? remote.deleteGroup : local.deleteGroup;
export const joinGroup = isRemote ? remote.joinGroup : local.joinGroup;
export const groupPreview = isRemote ? remote.groupPreview : local.groupPreview;
export const claimPlaceholder = isRemote ? remote.claimPlaceholder : local.claimPlaceholder;
export const saveExpense = isRemote ? remote.saveExpense : local.saveExpense;
export const importExpenses = isRemote ? remote.importExpenses : local.importExpenses;
export const deleteExpense = isRemote ? remote.deleteExpense : local.deleteExpense;
export const addComment = isRemote ? remote.addComment : local.addComment;
export const setUsername = isRemote ? remote.setUsername : local.setUsername;
export const findPerson = isRemote ? remote.findPerson : local.findPerson;
export const sendFriendRequest = isRemote ? remote.sendFriendRequest : local.sendFriendRequest;
export const respondFriendRequest = isRemote ? remote.respondFriendRequest : local.respondFriendRequest;
export const myFriendRequests = isRemote ? remote.myFriendRequests : local.myFriendRequests;
export const uploadAvatar = isRemote ? remote.uploadAvatar : local.uploadAvatar;
export const removeAvatar = isRemote ? remote.removeAvatar : local.removeAvatar;
export const uploadReceipt = isRemote ? remote.uploadReceipt : local.uploadReceipt;
export const receiptUrl = isRemote ? remote.receiptUrl : local.receiptUrl;
export const removeFriend = isRemote ? remote.removeFriend : local.removeFriend;
export const blockUser = isRemote ? remote.blockUser : local.blockUser;
export const unblockUser = isRemote ? remote.unblockUser : local.unblockUser;
export const registerDevice = isRemote ? remote.registerDevice : local.registerDevice;
export const sendReminder = isRemote ? remote.sendReminder : local.sendReminder;
export const myBlocks = isRemote ? remote.myBlocks : local.myBlocks;
export const reportUser = isRemote ? remote.reportUser : local.reportUser;
export const runRecurring = isRemote ? remote.runRecurring : local.runRecurring;

// Online only.
export const signInAsGuest = remote.signInAsGuest;
export const saveAccount = remote.saveAccount;
export const signInWithProvider = remote.signInWithProvider;
export const handleAuthUrl = remote.handleAuthUrl;
export const setNewPassword = remote.setNewPassword;
export const startSync = isRemote ? remote.start : () => {};
