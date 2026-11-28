/**
 * Home page route: loads the editable texts on the server (edited at /admin_texts) and renders the page.
 */

import HomePage from "./HomePage";
import { loadSiteTexts } from "@/lib/siteTextsServer";

// Re-read the texts at most every 5 minutes; saving at /admin_texts refreshes the page immediately.
export const revalidate = 300;

export default async function Page() {
  return <HomePage texts={await loadSiteTexts()} />;
}
