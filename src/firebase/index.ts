export {
  deleteCurrentFirebaseAccount,
  getCurrentFirebaseAccount,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  subscribeFirebaseAuth,
  type AuthAccount,
  type AuthActionResult,
} from './auth';
export {
  getFirebaseApp,
  getFirebaseAuth,
  getFirebaseDb,
  getFirebaseStorage,
  isFirebaseConfigured,
  readFirebaseConfig,
  type FirebaseEnvConfig,
} from './config';
export {
  createFirebaseContentSource,
  firestoreContentTransport,
  syncRemoteContentAndFlags,
  type RemoteContentTransport,
  type RemoteSyncSummary,
} from './contentDelivery';
export {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedEnvelope,
} from './crypto';
export {
  deleteAllCloudUserData,
  downloadAndDecryptBackup,
  evaluateCloudBackupGate,
  firebaseBackupAdapter,
  uploadEncryptedBackup,
  type BackupOperationResult,
  type BackupPersistenceAdapter,
  type CloudBackupGateInput,
  type CloudBackupGateResult,
  type RestoreOperationResult,
  type StoredBackupRecord,
} from './sync';
