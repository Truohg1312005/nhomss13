import { handle } from "../lib/router.js";

export default async function handler(req, res) {
  return handle(req, res);
}
