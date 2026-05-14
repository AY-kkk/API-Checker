window.keyManager = (function () {
  const logger = window.debugLogger || console;
  const API_KEY_PLACEHOLDER = "{{API_KEY}}";
  let sessionCryptoKey = null;
  let encryptedSessionKey = null;

  function assertCryptoAvailable() {
    if (!window.crypto?.subtle || !window.crypto.getRandomValues) {
      throw new Error("当前浏览器不支持 Web Crypto，无法安全载入会话密钥。");
    }
  }

  async function loadSessionKey(rawKey) {
    logger.info("准备载入会话密钥", { inputLength: rawKey.length, cryptoAvailable: Boolean(window.crypto?.subtle && window.crypto.getRandomValues) });
    if (!rawKey) {
      logger.warn("会话密钥载入被阻止：输入为空");
      throw new Error("请输入会话密钥后再载入。");
    }
    assertCryptoAvailable();
    const encodedKey = new TextEncoder().encode(rawKey);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    sessionCryptoKey = await window.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    encryptedSessionKey = {
      iv,
      cipherText: await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, sessionCryptoKey, encodedKey),
    };
    logger.info("会话密钥已加密载入", { ivLength: iv.byteLength, cipherTextBytes: encryptedSessionKey.cipherText.byteLength, persisted: false });
  }

  function clearSessionKey() {
    logger.info("清除会话密钥内存状态", { hadCryptoKey: Boolean(sessionCryptoKey), hadCipherText: Boolean(encryptedSessionKey) });
    sessionCryptoKey = null;
    encryptedSessionKey = null;
  }

  async function decryptSessionKey() {
    logger.info("准备解密会话密钥", { hasCryptoKey: Boolean(sessionCryptoKey), hasCipherText: Boolean(encryptedSessionKey) });
    if (!sessionCryptoKey || !encryptedSessionKey) {
      logger.warn("会话密钥解密跳过：内存中没有已载入密钥");
      return "";
    }
    try {
      const decrypted = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: encryptedSessionKey.iv },
        sessionCryptoKey,
        encryptedSessionKey.cipherText
      );
      const decoded = new TextDecoder().decode(decrypted);
      logger.info("会话密钥解密成功", { outputLength: decoded.length });
      return decoded;
    } catch (error) {
      logger.error("会话密钥解密失败", { error: error.message || "未知错误" });
      clearSessionKey();
      throw new Error("会话密钥解密失败，请重新载入密钥。");
    }
  }

  async function prepareCurlForAnalyze(rawCurl) {
    logger.info("准备分析执行用 cURL", { curl: logger.summarizeCurl?.(rawCurl) });
    if (!rawCurl.includes(API_KEY_PLACEHOLDER)) {
      logger.info("cURL 不包含密钥占位符，跳过替换");
      return { curl: rawCurl, sessionKey: "" };
    }
    const sessionKey = await decryptSessionKey();
    if (!sessionKey) {
      logger.warn("cURL 包含密钥占位符，但未载入会话密钥");
      throw new Error("当前 cURL 包含 {{API_KEY}}，请先载入会话密钥。密钥不会被保存。");
    }
    logger.info("密钥占位符已完成临时替换", { placeholderCount: (rawCurl.match(/\{\{API_KEY\}\}/g) || []).length, outputLength: rawCurl.split(API_KEY_PLACEHOLDER).join(sessionKey).length });
    return {
      curl: rawCurl.split(API_KEY_PLACEHOLDER).join(sessionKey),
      sessionKey,
    };
  }

  function sanitizeSensitiveResult(result, sessionKey) {
    if (!sessionKey) {
      logger.info("结果脱敏跳过：本次请求未使用会话密钥");
      return result;
    }
    try {
      const sanitized = JSON.parse(
        JSON.stringify(result, (key, value) =>
          typeof value === "string" ? value.split(sessionKey).join(API_KEY_PLACEHOLDER) : value
        )
      );
      logger.info("结果脱敏完成", { usedPlaceholder: true, resultSummary: logger.summarizeAnalyzeResult?.(sanitized) });
      return sanitized;
    } catch (error) {
      logger.error("结果脱敏失败，返回原始结果对象", { error: error.message || "未知错误" });
      return result;
    }
  }

  return {
    API_KEY_PLACEHOLDER,
    loadSessionKey,
    clearSessionKey,
    prepareCurlForAnalyze,
    sanitizeSensitiveResult,
  };
})();
