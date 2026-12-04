"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminDb = exports.FIRESTORE_DATABASE_ID = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
exports.FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';
const app = (0, app_1.getApps)().length > 0 ? (0, app_1.getApp)() : (0, app_1.initializeApp)();
exports.adminDb = (0, firestore_1.getFirestore)(app, exports.FIRESTORE_DATABASE_ID);
//# sourceMappingURL=firebaseAdmin.js.map