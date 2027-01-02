import { DemoPage } from "@/components/site/demo";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("demo", "/demo");
export default async function Demo() { const t = await getWords("demo"); return <DemoPage eyebrow="Interactive demo" title={t.title!} intro={t.intro!} />; }
