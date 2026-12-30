/* KD Mail – Experiment API (kører med fulde Thunderbird-rettigheder).
 * Serverindstillinger er låst her, så siden i tilføjelsen kun kan sende
 * brugernavn, adgangskode, navn og signatur. */
"use strict";

var { ExtensionCommon } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionCommon.sys.mjs"
);
var { ExtensionUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionUtils.sys.mjs"
);
var { MailServices } = ChromeUtils.importESModule(
  "resource:///modules/MailServices.sys.mjs"
);
var { AddonManager } = ChromeUtils.importESModule(
  "resource://gre/modules/AddonManager.sys.mjs"
);

const KD = {
  domain: "kd.dk",
  imap: { host: "mail.simply.com", port: 143 }, // STARTTLS
  smtp: { host: "smtp.simply.com", port: 587 }, // STARTTLS
};

function findKdIdentity() {
  for (const account of MailServices.accounts.accounts) {
    for (const identity of account.identities) {
      if ((identity.email || "").toLowerCase().endsWith("@" + KD.domain)) {
        return { account, identity };
      }
    }
  }
  return null;
}

async function storeLogin(scheme, host, username, password) {
  const origin = `${scheme}://${host}`;
  for (const old of Services.logins.findLogins(origin, null, origin)) {
    if (old.username === username) Services.logins.removeLogin(old);
  }
  const info = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(
    Ci.nsILoginInfo
  );
  info.init(origin, null, origin, username, password, "", "");
  await Services.logins.addLoginAsync(info);
}

// Sæt kun egenskaber, som Thunderbird-versionen kender – ukendte navne giver ellers en fejl
function trySet(obj, prop, value) {
  try {
    if (prop in obj) {
      obj[prop] = value;
      return true;
    }
  } catch (e) {
    console.error(`KD Mail: kunne ikke sætte ${prop}`, e);
  }
  return false;
}

function applySignature(identity, html) {
  trySet(identity, "htmlSigFormat", true);
  trySet(identity, "htmlSigText", html);
  trySet(identity, "attachSignature", false);
  trySet(identity, "suppressSigSep", true); // ingen "-- " linje
  trySet(identity, "sigBottom", true);
  trySet(identity, "sigOnReply", true);
  trySet(identity, "sigOnForward", true);
  trySet(identity, "composeHtml", true);
}

function outgoingService() {
  // TB 128+: MailServices.outgoingServer, ældre: MailServices.smtp
  return MailServices.outgoingServer || MailServices.smtp;
}

function findOutgoing(email) {
  const svc = outgoingService();
  for (const server of svc.servers) {
    let host = "";
    try {
      host = server.QueryInterface(Ci.nsISmtpServer).hostname;
    } catch (e) {
      host = server.hostname || server.serverURI?.host || "";
    }
    if (host === KD.smtp.host && server.username === email) return server;
  }
  return null;
}

function createOutgoing(email) {
  const svc = outgoingService();
  let server;
  try {
    server = svc.createServer("smtp");
  } catch (e) {
    server = svc.createServer();
  }
  let smtp = server;
  try {
    smtp = server.QueryInterface(Ci.nsISmtpServer);
  } catch (e) {}
  smtp.hostname = KD.smtp.host;
  smtp.port = KD.smtp.port;
  server.socketType = Ci.nsMsgSocketType.alwaysSTARTTLS;
  server.authMethod = Ci.nsMsgAuthMethod.passwordCleartext;
  server.username = email;
  try {
    server.description = "KD (Simply.com)";
  } catch (e) {}
  return server;
}

this.kdAccount = class extends ExtensionCommon.ExtensionAPI {
  getAPI(context) {
    return {
      kdAccount: {
        async findExisting() {
          const hit = findKdIdentity();
          if (!hit) return null;
          return {
            accountId: hit.account.key,
            identityId: hit.identity.key,
            email: hit.identity.email,
          };
        },

        async create({ localPart, password, fullName, signatureHtml }) {
          localPart = String(localPart || "").trim().toLowerCase();
          if (!/^[a-z0-9._+-]+$/.test(localPart)) {
            throw new ExtensionUtils.ExtensionError(
              "Ugyldigt brugernavn – brug kun bogstaver, tal, punktum og bindestreg."
            );
          }
          const email = `${localPart}@${KD.domain}`;
          if (findKdIdentity()) {
            throw new ExtensionUtils.ExtensionError(
              "Der findes allerede en @kd.dk-konto i KD Mail."
            );
          }
          const am = MailServices.accounts;
          let step = "start";
          let incoming = null, createdIncoming = false;
          let outgoing = null, createdOutgoing = false;
          let account = null;
          try {
            // Indgående (IMAP) – genbrug serveren, hvis et tidligere forsøg nåede at oprette den
            step = "indgående server (IMAP)";
            incoming = am.findServer(email, KD.imap.host, "imap");
            if (!incoming) {
              incoming = am.createIncomingServer(email, KD.imap.host, "imap");
              createdIncoming = true;
            }
            trySet(incoming, "port", KD.imap.port);
            trySet(incoming, "socketType", Ci.nsMsgSocketType.alwaysSTARTTLS);
            trySet(incoming, "authMethod", Ci.nsMsgAuthMethod.passwordCleartext);
            trySet(incoming, "prettyName", email);

            // Udgående (SMTP)
            step = "udgående server (SMTP)";
            outgoing = findOutgoing(email);
            if (!outgoing) {
              outgoing = createOutgoing(email);
              createdOutgoing = true;
            }

            // Adgangskoder – fejler det, spørger Thunderbird blot efter adgangskoden første gang
            step = "adgangskode";
            try {
              await storeLogin("imap", KD.imap.host, email, password);
              await storeLogin("smtp", KD.smtp.host, email, password);
            } catch (e) {
              console.error("KD Mail: kunne ikke gemme adgangskoden", e);
            }

            // Identitet + signatur
            step = "identitet";
            const identity = am.createIdentity();
            identity.email = email;
            identity.fullName = fullName;
            if (!trySet(identity, "smtpServerKey", outgoing.key)) {
              trySet(identity, "outgoingServerKey", outgoing.key);
            }
            trySet(identity, "valid", true);
            applySignature(identity, signatureHtml);

            // Konto – genbrug en konto, der allerede bruger serveren
            step = "konto";
            try {
              account = am.findAccountForServer(incoming);
            } catch (e) {
              account = null;
            }
            if (!account) {
              account = am.createAccount();
              account.incomingServer = incoming;
            }
            account.addIdentity(identity);
            if (!am.defaultAccount) am.defaultAccount = account;

            step = "gem";
            try {
              am.saveAccountInfo();
            } catch (e) {}
            Services.prefs.savePrefFile(null);

            // Hent mappelisten med det samme
            try {
              incoming.performExpand(null);
            } catch (e) {}

            return { accountId: account.key, identityId: identity.key, email };
          } catch (e) {
            console.error(`KD Mail: kontooprettelse fejlede ved ${step}`, e);
            // Ryd op, så et nyt forsøg starter forfra
            if (!account) {
              try {
                if (createdIncoming && incoming) am.removeIncomingServer(incoming, true);
              } catch (e2) {}
              try {
                if (createdOutgoing && outgoing) outgoingService().deleteServer(outgoing);
              } catch (e2) {}
            }
            throw new ExtensionUtils.ExtensionError(
              `Kontoen kunne ikke oprettes (${step}): ${e && e.message ? e.message : e}`
            );
          }
        },

        async checkForUpdate() {
          // Tjek straks for en ny KD-tilføjelse (ellers gør Thunderbird det kun én gang i døgnet)
          const addon = await AddonManager.getAddonByID(context.extension.id);
          if (!addon) return false;
          return new Promise((resolve) => {
            addon.findUpdates(
              {
                onUpdateAvailable(a, install) {
                  install.install();
                  resolve(true);
                },
                onNoUpdateAvailable() {
                  resolve(false);
                },
                onUpdateFinished() {
                  resolve(false);
                },
              },
              AddonManager.UPDATE_WHEN_USER_REQUESTED
            );
          });
        },

        async updateIdentity({ identityId, fullName, signatureHtml }) {
          const identity = MailServices.accounts.getIdentity(identityId);
          if (!identity) {
            throw new ExtensionUtils.ExtensionError("Identiteten blev ikke fundet.");
          }
          if (fullName) identity.fullName = fullName;
          applySignature(identity, signatureHtml);
          Services.prefs.savePrefFile(null);
          return true;
        },
      },
    };
  }
};
