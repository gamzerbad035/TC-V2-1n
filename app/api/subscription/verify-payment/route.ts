// Retire the unauthenticated activation path. Every activation now needs a
// server-owned invoice, the cooperative session and verified provider payment.
export { POST } from "../../cooperative/subscription/verify-payment/route";
