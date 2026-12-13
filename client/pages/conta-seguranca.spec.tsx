/**
 * Segurança rodada 2 — cliente: confirmar e-mail, cadastro neutro,
 * login com segundo fator, setup/desativação de 2FA admin no Perfil e
 * exclusão LGPD. Fetch stubado com os contratos de server/routes/auth.ts;
 * nenhum dado real é afirmado.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import ConfirmarEmail from "./ConfirmarEmail";
import CriarConta from "./CriarConta";
import Login from "./Login";
import SegurancaConta from "@/components/conta/SegurancaConta";
import { resolverSeo } from "@shared/seo";

vi.mock("@/components/Header", () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const resp = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const mock = vi.fn(async (url: string, init?: RequestInit) => handler(String(url), init));
  vi.stubGlobal("fetch", mock);
  return mock;
}

const bodyOf = (mock: ReturnType<typeof stubFetch>, urlPart: string) => {
  const call = mock.mock.calls.find(([u]) => String(u).includes(urlPart));
  return call ? JSON.parse(String(call[1]?.body ?? "{}")) : null;
};

describe("/confirmar-email", () => {
  it("rota é noindex", () => {
    expect(resolverSeo("/confirmar-email").indexavel).toBe(false);
  });

  it("token válido: chama verify-email uma vez e mostra sucesso", async () => {
    const token = "a".repeat(64);
    const fetchMock = stubFetch(() => resp(200, { ok: true, message: "E-mail confirmado. Faça login para continuar." }));
    render(
      <MemoryRouter initialEntries={[`/confirmar-email?token=${token}`]}>
        <ConfirmarEmail />
      </MemoryRouter>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/Confirmando/);
    expect(await screen.findByText(/E-mail confirmado/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodyOf(fetchMock, "/verify-email")).toEqual({ token });
    expect(screen.getByRole("link", { name: "Ir para o login" })).toHaveAttribute("href", "/login");
  });

  it("token expirado: erro honesto + reenvio neutro (mensagem do servidor)", async () => {
    const fetchMock = stubFetch((url) =>
      url.includes("verify-email")
        ? resp(400, { error: "Link de confirmação inválido ou expirado." })
        : resp(202, { ok: true, message: "Se o e-mail estiver cadastrado e ainda não confirmado, enviaremos um novo link de confirmação." }),
    );
    render(
      <MemoryRouter initialEntries={[`/confirmar-email?token=${"b".repeat(64)}`]}>
        <ConfirmarEmail />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/inválido ou expirado/);
    fireEvent.change(screen.getByLabelText("E-mail da conta"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Pedir novo link/ }));
    expect(await screen.findByText(/Se o e-mail estiver cadastrado/)).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/resend-verification")).toEqual({ email: "a@b.com" });
  });

  it("sem token: não chama a API e oferece reenvio; SMTP ausente (503) é honesto", async () => {
    const fetchMock = stubFetch(() =>
      resp(503, { error: "Envio de e-mail não configurado neste servidor. Contate o administrador." }),
    );
    render(
      <MemoryRouter initialEntries={["/confirmar-email"]}>
        <ConfirmarEmail />
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/não traz o código/);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("E-mail da conta"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Pedir novo link/ }));
    expect(await screen.findByText(/não configurado neste servidor/)).toBeInTheDocument();
  });
});

describe("cadastro neutro (202)", () => {
  it("não afirma conta criada nem e-mail enviado, e não loga automaticamente", async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes("ibge")) return resp(200, [{ nome: "São Paulo" }]);
      return resp(202, {
        ok: true,
        message: "Se os dados estiverem corretos, enviaremos um e-mail para confirmar a conta. Se já tiver conta, faça login ou recupere a senha.",
      });
    });
    const { container } = render(
      <MemoryRouter initialEntries={["/criar-conta"]}>
        <CriarConta />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: "Pessoa Teste" } });
    fireEvent.change(screen.getByLabelText(/^CPF/), { target: { value: "52998224725" } });
    fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText(/Data de nascimento/), { target: { value: "1990-01-01" } });
    fireEvent.change(screen.getByLabelText(/Estado \(UF\)/), { target: { value: "SP" } });
    await waitFor(() => expect(screen.getByRole("option", { name: "São Paulo" })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Cidade/), { target: { value: "São Paulo" } });
    fireEvent.change(screen.getByLabelText(/^Senha/), { target: { value: "senha-bem-longa-1" } });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/), { target: { value: "senha-bem-longa-1" } });
    fireEvent.click(container.querySelector("#criar-termos")!);
    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByText("Solicitação registrada")).toBeInTheDocument();
    expect(screen.getByText(/Se os dados estiverem corretos/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Conta criada com sucesso|Enviamos um e-mail/);
    expect(localStorage.getItem("authUser")).toBeNull();
    expect(bodyOf(fetchMock, "/register")).toMatchObject({ email: "a@b.com" });
  });
});

describe("login com segundo fator", () => {
  it("código de 6 dígitos vai como totp_code; recuperação como recovery_code", async () => {
    const fetchMock = stubFetch(() => resp(401, { error: "Credenciais invalidas." }));
    const { container } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-bem-longa-1" } });
    fireEvent.click(screen.getByRole("button", { name: /verificação em duas etapas/ }));
    fireEvent.change(screen.getByLabelText(/Código de verificação/), { target: { value: "123456" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/login")).toEqual({
      email: "a@b.com",
      password: "senha-bem-longa-1",
      totp_code: "123456",
    });

    fetchMock.mockClear();
    fireEvent.change(screen.getByLabelText(/Código de verificação/), { target: { value: "ABCD-EFGH-IJKL" } });
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(bodyOf(fetchMock, "/login")).toMatchObject({ recovery_code: "ABCD-EFGH-IJKL" });
    expect(bodyOf(fetchMock, "/login")).not.toHaveProperty("totp_code");
  });

  it("403 de e-mail não confirmado oferece pedir novo link", async () => {
    stubFetch(() => resp(403, { error: "Confirme seu e-mail para entrar." }));
    const { container } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-bem-longa-1" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("link", { name: /Pedir novo link/ })).toHaveAttribute("href", "/confirmar-email");
  });
});

describe("SegurancaConta (Perfil)", () => {
  const mount = (props: Partial<Parameters<typeof SegurancaConta>[0]> = {}) =>
    render(
      <MemoryRouter initialEntries={["/perfil"]}>
        <Routes>
          <Route
            path="/perfil"
            element={
              <SegurancaConta email="a@b.com" role="user" emailVerified totpEnabled={false} {...props} />
            }
          />
          <Route path="/login" element={<p>tela de login</p>} />
        </Routes>
      </MemoryRouter>,
    );

  it("não-admin: sem seção de 2FA, com exclusão LGPD guardada por senha + EXCLUIR", async () => {
    const fetchMock = stubFetch(() => resp(200, { ok: true, message: "Conta e dados pessoais excluídos. Sessões revogadas." }));
    mount();
    expect(screen.queryByText(/Verificação em duas etapas \(admin\)/)).not.toBeInTheDocument();
    expect(screen.getByText(/irreversível/)).toBeInTheDocument();
    const botao = screen.getByRole("button", { name: /Excluir minha conta/ });
    expect(botao).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Senha atual"), { target: { value: "senha-bem-longa-1" } });
    fireEvent.change(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: "excluir" } });
    expect(botao).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: "EXCLUIR" } });
    expect(botao).toBeEnabled();
    localStorage.setItem("authUser", "{}");
    fireEvent.click(botao);
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([u]) => String(u).includes("/api/auth/account"));
    expect(call?.[1]?.method).toBe("DELETE");
    expect(bodyOf(fetchMock, "/api/auth/account")).toEqual({
      password: "senha-bem-longa-1",
      confirm: "EXCLUIR",
    });
    expect(localStorage.getItem("authUser")).toBeNull();
  });

  it("admin: setup mostra segredo uma vez (só memória), confirma e mostra códigos de recuperação uma vez", async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes("/2fa/status")) return resp(200, { enabled: false, recovery_codes_remaining: 0, encryption_configured: true });
      if (url.includes("/2fa/setup")) return resp(200, { secret: "JBSWY3DPEHPK3PXP", otpauth_uri: "otpauth://totp/x?secret=JBSWY3DPEHPK3PXP", expires_in_minutes: 10, message: "Escaneie no app autenticador e confirme com um código para ativar. Sem confirmação, nada muda no login." });
      if (url.includes("/2fa/confirm")) return resp(200, { ok: true, recovery_codes: ["AAAA-BBBB-CCCC", "DDDD-EEEE-FFFF"], message: "Segundo fator ativado. Guarde os códigos de recuperação fora do servidor; eles só aparecem agora." });
      return resp(500, {});
    });
    mount({ role: "admin", emailVerified: false });
    expect(await screen.findByText(/Desativada/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Senha atual", { selector: "#seguranca-senha-2fa" }), {
      target: { value: "senha-bem-longa-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Ativar verificação/ }));
    expect(await screen.findByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    fireEvent.change(screen.getByLabelText(/Código de 6 dígitos/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar e ativar/ }));
    expect(await screen.findByText("AAAA-BBBB-CCCC")).toBeInTheDocument();
    expect(screen.queryByText("JBSWY3DPEHPK3PXP")).not.toBeInTheDocument();
    expect(bodyOf(fetchMock, "/2fa/confirm")).toEqual({ password: "senha-bem-longa-1", code: "123456" });
    fireEvent.click(screen.getByRole("button", { name: /Já guardei/ }));
    expect(screen.queryByText("AAAA-BBBB-CCCC")).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it("admin com 2FA ativo: desativar e excluir pedem código", async () => {
    const fetchMock = stubFetch((url) => {
      if (url.includes("/2fa/status")) return resp(200, { enabled: true, recovery_codes_remaining: 7, encryption_configured: true });
      if (url.includes("/2fa/disable")) return resp(200, { ok: true, message: "Segundo fator desativado." });
      return resp(500, {});
    });
    mount({ role: "admin", totpEnabled: true });
    expect(await screen.findByText(/restam 7 código/)).toBeInTheDocument();
    // Exclusão com 2FA exige código além de senha + EXCLUIR.
    fireEvent.change(screen.getByLabelText("Senha atual", { selector: "#excluir-senha" }), {
      target: { value: "senha-bem-longa-1" },
    });
    fireEvent.change(screen.getByLabelText(/Digite EXCLUIR/), { target: { value: "EXCLUIR" } });
    expect(screen.getByRole("button", { name: /Excluir minha conta/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Código do autenticador/, { selector: "#excluir-codigo" }), {
      target: { value: "123456" },
    });
    expect(screen.getByRole("button", { name: /Excluir minha conta/ })).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Senha atual", { selector: "#seguranca-senha-2fa" }), {
      target: { value: "senha-bem-longa-1" },
    });
    fireEvent.change(screen.getByLabelText(/Código do autenticador/, { selector: "#seguranca-codigo-desativar" }), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Desativar verificação/ }));
    expect(await screen.findByText("Segundo fator desativado.")).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/2fa/disable")).toEqual({ password: "senha-bem-longa-1", totp_code: "654321" });
  });

  it("e-mail não confirmado: reenvio mostra a mensagem neutra do servidor", async () => {
    stubFetch(() => resp(202, { ok: true, message: "Se o e-mail estiver cadastrado e ainda não confirmado, enviaremos um novo link de confirmação." }));
    mount({ emailVerified: false });
    expect(screen.getByText(/ainda não confirmado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Pedir novo link/ }));
    expect(await screen.findByText(/Se o e-mail estiver cadastrado/)).toBeInTheDocument();
  });
});
