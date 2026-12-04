import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { ConfigurationError } from "./errors.js";

interface ServiceAccountJson {
  project_id: string;
  client_email: string;
  private_key: string;
}

function isServiceAccount(value: unknown): value is ServiceAccountJson {
  if (!value || typeof value !== "object") return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.project_id === "string" &&
    typeof account.client_email === "string" &&
    typeof account.private_key === "string"
  );
}

function getAdminApp() {
  const existing = getApps().find((app) => app.name === "xchangegift-server");
  if (existing) return existing;

  const encodedAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!encodedAccount) throw new ConfigurationError();

  let accountValue: unknown;
  try {
    accountValue = JSON.parse(encodedAccount);
  } catch {
    throw new ConfigurationError();
  }
  if (!isServiceAccount(accountValue)) throw new ConfigurationError();

  return initializeApp(
    {
      credential: cert({
        projectId: accountValue.project_id,
        clientEmail: accountValue.client_email,
        privateKey: accountValue.private_key.replace(/\\n/g, "\n"),
      }),
      projectId: accountValue.project_id,
    },
    "xchangegift-server",
  );
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminFirestore() {
  return getFirestore(getAdminApp());
}
