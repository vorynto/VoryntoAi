import { Button } from "@/components/ui";
import { signInWithGoogle } from "./actions";
export const GoogleButton = ({ next }: { next: string }) => process.env.NEXT_PUBLIC_GOOGLE_AUTH !== "true" ? null : (
  <form action={signInWithGoogle} className="mt-6"><input type="hidden" name="next" value={next} /><Button type="submit" variant="secondary" className="w-full">Continue with Google</Button></form>
);
