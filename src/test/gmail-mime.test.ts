import { describe, expect, it } from "vitest";

import {
  buildReplyMessage,
  decodeBase64Url,
  encodeRawMessage,
  extractBodyText,
  parseAddress,
  parseBatchResponse,
  replySubject,
} from "@/lib/gmail-mime";

const b64url = (s: string) => encodeRawMessage(s);

describe("reading emails", () => {
  it("prefers the plain text part and keeps accents", () => {
    const text = extractBodyText({
      mimeType: "multipart/alternative",
      parts: [
        { mimeType: "text/plain", body: { data: b64url("Olá, tudo bem?\r\nAté amanhã.") } },
        { mimeType: "text/html", body: { data: b64url("<p>ignorado</p>") } },
      ],
    });
    expect(text).toBe("Olá, tudo bem?\nAté amanhã.");
  });

  it("falls back to the HTML part as readable text", () => {
    const text = extractBodyText({
      mimeType: "text/html",
      body: { data: b64url("<style>p{}</style><p>Oi &amp; tchau</p><p>Linha 2</p>") },
    });
    expect(text).toBe("Oi & tchau\nLinha 2");
  });

  it("splits a sender into name and address", () => {
    expect(parseAddress('"Ana Lima" <ana@exemplo.com>')).toEqual({
      name: "Ana Lima",
      email: "ana@exemplo.com",
    });
    expect(parseAddress("ana@exemplo.com")).toEqual({
      name: "ana@exemplo.com",
      email: "ana@exemplo.com",
    });
  });

  it("reads each inner response of a batch, including failures", () => {
    const body = [
      "--batch_abc",
      "Content-Type: application/http",
      "",
      "HTTP/1.1 200 OK",
      "Content-Type: application/json",
      "",
      '{"id":"m1"}',
      "--batch_abc",
      "Content-Type: application/http",
      "",
      "HTTP/1.1 404 Not Found",
      "Content-Type: application/json",
      "",
      '{"error":{"code":404}}',
      "--batch_abc--",
    ].join("\r\n");
    const parts = parseBatchResponse("multipart/mixed; boundary=batch_abc", body);
    expect(parts).toEqual([
      { status: 200, body: '{"id":"m1"}' },
      { status: 404, body: '{"error":{"code":404}}' },
    ]);
  });
});

describe("writing replies", () => {
  it("adds Re: only once", () => {
    expect(replySubject("Orçamento")).toBe("Re: Orçamento");
    expect(replySubject("RE: Orçamento")).toBe("RE: Orçamento");
  });

  it("answers the sender in the same conversation", () => {
    const message = buildReplyMessage({
      to: { name: "Ana Lima", email: "ana@exemplo.com" },
      subject: "Proposta",
      text: "Oi Ana,\nSegue em anexo.",
      inReplyTo: "<abc@mail>",
      references: "<old@mail>",
      boundary: "b1",
    });
    expect(message).toContain("To: Ana Lima <ana@exemplo.com>");
    expect(message).toContain("Subject: Re: Proposta");
    expect(message).toContain("In-Reply-To: <abc@mail>");
    expect(message).toContain("References: <old@mail> <abc@mail>");
    expect(message).toContain("Oi Ana,\r\nSegue em anexo.");
  });

  it("cannot be tricked into adding extra recipients through the subject", () => {
    const message = buildReplyMessage({
      to: { name: "Ana", email: "ana@exemplo.com" },
      subject: "Oi\r\nBcc: espiao@exemplo.com",
      text: "ok",
      inReplyTo: "",
      references: "",
      boundary: "b1",
    });
    expect(message.split("\r\n").some((line) => line.startsWith("Bcc:"))).toBe(false);
  });

  it("encodes accented subjects and survives a round trip", () => {
    const message = buildReplyMessage({
      to: { name: "José", email: "jose@exemplo.com" },
      subject: "Reunião",
      text: "Até já",
      inReplyTo: "",
      references: "",
      boundary: "b1",
    });
    expect(message).toContain("Subject: =?UTF-8?B?");
    expect(decodeBase64Url(encodeRawMessage(message))).toBe(message);
  });
});
