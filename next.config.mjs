/** @type {import('next').NextConfig} */
const config = process.env.CANASTA_PAGES === "1"
  ? { output: "export", basePath: "/CanastaGT" }
  : {};

export default config;
