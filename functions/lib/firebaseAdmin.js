"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminDb = exports.FIRESTORE_DATABASE_ID = exports.PROJECT_ID = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
exports.PROJECT_ID = 'gen-lang-client-0313296743';
exports.FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-c31b5a2a-ae61-4b68-bca1-14778d440031';
const app = (0, app_1.getApps)().length > 0 ? (0, app_1.getApp)() : (0, app_1.initializeApp)({ projectId: exports.PROJECT_ID });
exports.adminDb = (0, firestore_1.getFirestore)(app, exports.FIRESTORE_DATABASE_ID);
//# sourceMappingURL=firebaseAdmin.js.map