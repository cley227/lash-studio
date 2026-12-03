export class ApiError extends Error {
  constructor(message, status = 0, code = "", data = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function api(path, options = {}) {
  const { method = "GET", body, formData, headers = {} } = options;
  const request = {
    method,
    credentials: "same-origin",
    headers: { ...headers },
  };

  if (formData) {
    request.body = formData;
  } else if (body !== undefined) {
    request.headers["content-type"] = "application/json";
    request.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, request);
  } catch {
    throw new ApiError("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    if (response.status === 401 && !path.endsWith("/login")) {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }
    throw new ApiError(
      data.error || "Não foi possível concluir agora.",
      response.status,
      data.code || "",
      data,
    );
  }

  return data;
}
