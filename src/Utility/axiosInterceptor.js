import axios from "axios";

function formatRateLimitError(error) {
  const retryAfterHeader = error.response?.headers?.["retry-after"];
  const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  let message =
    error.response?.data?.message ||
    "Too many requests. Please try again later.";

  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    error.retryAfterSeconds = retryAfterSeconds;
    const waitText =
      retryAfterSeconds >= 60
        ? `${Math.ceil(retryAfterSeconds / 60)} minute(s)`
        : `${retryAfterSeconds} second(s)`;
    if (!/try again|wait/i.test(message)) {
      message = `${message} Please try again in ${waitText}.`;
    }
  }

  error.message = message;
  if (error.response?.data && typeof error.response.data === "object") {
    error.response.data.message = message;
  }
}

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;

    if (status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    } else if (status === 429) {
      formatRateLimitError(error);
    }

    return Promise.reject(error);
  }
);
