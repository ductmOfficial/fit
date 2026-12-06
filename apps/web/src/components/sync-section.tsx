import { getSyncState, hasOwnData } from "@fit/db";
import { Button, Checkbox, TextField } from "@ductmofficial/sen-ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type SubmitEvent } from "react";

import { CloudIcon } from "lucide-react";

import { IconTile } from "./fitness";
import { CARD } from "./metrics";
import { getDb } from "../db/client";
import { invalidateData } from "../db/queries";
import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";
import { isDemo } from "../lib/demo";
import { formatClockTime, formatDate } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { refreshSyncStatus, runSync, useSyncStatus } from "../lib/sync";
import { SyncHttpError, createSyncApi } from "../lib/sync-api";
import { InvalidRecoveryCodeError, joinSync, turnOffSync, turnOnSync } from "../lib/sync-engine";
import { saveCurrentData } from "./backup-section";

type Step =
  | { kind: "menu" }
  | { kind: "turn-on" }
  | { kind: "show-code"; code: string }
  | { kind: "join" }
  | { kind: "confirm-join"; code: string };

function messageFor(error: unknown): MessageKey {
  if (error instanceof InvalidRecoveryCodeError) return "sync.wrongCode";
  if (error instanceof SyncHttpError) {
    if (error.code === "wrong-signup-code") return "sync.wrongSignupCode";
    if (error.code === "signup-closed") return "sync.signupClosed";
  }
  return "sync.failed";
}

/** Turns sync on, joins another device's data, shows status, and turns sync off. */
export function SyncSection() {
  const t = useT();
  const { locale } = usePreferences();
  const client = useQueryClient();
  const status = useSyncStatus();
  const [step, setStep] = useState<Step>({ kind: "menu" });
  const [signupCode, setSignupCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [shownCode, setShownCode] = useState<string | null>(null);
  const [confirmingOff, setConfirmingOff] = useState(false);

  useEffect(() => {
    void refreshSyncStatus();
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  };

  const onTurnOn = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void attempt(async () => {
      const code = await turnOnSync(await getDb(), createSyncApi(), signupCode.trim());
      setSaved(false);
      setStep({ kind: "show-code", code });
    });
  };

  const join = (code: string) =>
    attempt(async () => {
      await joinSync(await getDb(), createSyncApi(), code);
      await invalidateData(client);
      await refreshSyncStatus();
      setStep({ kind: "menu" });
    });

  const onJoin = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = recoveryCode.trim();
    void attempt(async () => {
      if (await hasOwnData(await getDb())) setStep({ kind: "confirm-join", code });
      else await join(code);
    });
  };

  const on = status.phase !== "off";

  if (isDemo()) {
    return (
      <section aria-labelledby="sync-title" className={`flex flex-col gap-3 p-4 md:p-5 ${CARD}`}>
        <div className="flex min-h-11 items-center gap-2.5">
          <IconTile icon={CloudIcon} />
          <h2 id="sync-title" className="text-base font-semibold">
            {t("sync.title")}
          </h2>
        </div>
        <p className="text-sen-sm text-sen-fg-muted">{t("demo.noSync")}</p>
      </section>
    );
  }
  const last = status.lastSyncedAt ? new Date(status.lastSyncedAt) : null;

  return (
    <section aria-labelledby="sync-title" className={`flex flex-col gap-3 p-4 md:p-5 ${CARD}`}>
      <div className="flex min-h-11 items-center gap-2.5">
        <IconTile icon={CloudIcon} />
        <h2 id="sync-title" className="text-base font-semibold">
          {t("sync.title")}
        </h2>
      </div>

      {step.kind === "show-code" ? (
        <div className="flex flex-col gap-3 rounded-sen-md border-2 border-sen-accent p-3">
          <p>{t("sync.codeIntro")}</p>
          <p
            aria-label={t("sync.codeLabel")}
            className="rounded-sen-sm bg-sen-surface p-3 text-center font-sen-mono text-lg font-semibold tracking-wider break-all"
          >
            {step.code}
          </p>
          <p className="text-sen-sm text-sen-fg-muted">{t("sync.codeWarning")}</p>
          <Checkbox isSelected={saved} onChange={setSaved}>
            {t("sync.codeSaved")}
          </Checkbox>
          <Button
            disabled={!saved}
            onClick={() => {
              setStep({ kind: "menu" });
              void refreshSyncStatus();
            }}
          >
            {t("sync.done")}
          </Button>
        </div>
      ) : on ? (
        <div className="flex flex-col gap-3">
          <p role="status">
            {status.phase === "syncing"
              ? t("sync.syncing")
              : status.phase === "error"
                ? t("sync.offline")
                : last
                  ? t("sync.lastSynced", {
                      date: formatDate(last, locale),
                      time: formatClockTime(last, locale),
                    })
                  : t("sync.on")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={status.phase === "syncing"}
              onClick={() => void runSync()}
            >
              {t("sync.now")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void getDb()
                  .then((db) => getSyncState(db, "recoveryCode"))
                  .then((code) => {
                    setShownCode(shownCode ? null : (code ?? null));
                  });
              }}
            >
              {shownCode ? t("sync.hideCode") : t("sync.showCode")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmingOff(true);
              }}
            >
              {t("sync.turnOff")}
            </Button>
          </div>
          {shownCode && (
            <p className="rounded-sen-sm bg-sen-surface p-3 text-center font-sen-mono font-semibold tracking-wider break-all">
              {shownCode}
            </p>
          )}
          {confirmingOff && (
            <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
              <p>{t("sync.turnOffConfirm")}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    void getDb()
                      .then(turnOffSync)
                      .then(refreshSyncStatus)
                      .then(() => {
                        setConfirmingOff(false);
                        setShownCode(null);
                      });
                  }}
                >
                  {t("sync.turnOff")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setConfirmingOff(false);
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sen-sm text-sen-fg-muted">{t("sync.intro")}</p>
          {step.kind === "menu" && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setStep({ kind: "turn-on" });
                }}
              >
                {t("sync.turnOn")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setStep({ kind: "join" });
                }}
              >
                {t("sync.join")}
              </Button>
            </div>
          )}
          {step.kind === "turn-on" && (
            <form onSubmit={onTurnOn} noValidate className="flex flex-col gap-3">
              <TextField
                label={t("sync.signupCode")}
                description={t("sync.signupCodeHint")}
                value={signupCode}
                autoComplete="off"
                onChange={(event) => {
                  setSignupCode(event.target.value);
                }}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy || signupCode.trim() === ""}>
                  {t("sync.turnOn")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep({ kind: "menu" });
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </form>
          )}
          {step.kind === "join" && (
            <form onSubmit={onJoin} noValidate className="flex flex-col gap-3">
              <TextField
                label={t("sync.recoveryCode")}
                value={recoveryCode}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(event) => {
                  setRecoveryCode(event.target.value);
                }}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy || recoveryCode.trim() === ""}>
                  {t("sync.join")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep({ kind: "menu" });
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </form>
          )}
          {step.kind === "confirm-join" && (
            <div className="flex flex-col gap-3 rounded-sen-md border border-sen-border-subtle p-3">
              <p>{t("sync.replaceConfirm")}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => {
                    void (async () => {
                      await saveCurrentData();
                      await join(step.code);
                    })();
                  }}
                >
                  {t("sync.replace")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep({ kind: "menu" });
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {busy && <p role="status">{t("sync.working")}</p>}
      {error && (
        <p role="alert" className="text-sen-danger">
          {t(error)}
        </p>
      )}
    </section>
  );
}
