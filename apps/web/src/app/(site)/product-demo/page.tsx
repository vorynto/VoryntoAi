import { DemoPage } from "@/components/site/demo";
import { getWords, searchWords } from "@/lib/site";
export const generateMetadata = searchWords("product-demo", "/product-demo");
export default async function ProductDemo() { const t = await getWords("product-demo"); return <DemoPage eyebrow="Product demo" title={t.title!} intro={t.intro!} />; }
