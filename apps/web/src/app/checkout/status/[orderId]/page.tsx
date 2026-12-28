import { StatusPoller } from "./poller";
export default async function Status({ params }: { params: Promise<{ orderId: string }> }) { return <StatusPoller orderId={(await params).orderId} />; }
