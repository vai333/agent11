import { Suspense } from "react";
import CommandCenter from "@/components/app/CommandCenter";

export const metadata = { title: "Command — Agent11" };

export default function Page() {
  return (
    <Suspense>
      <CommandCenter />
    </Suspense>
  );
}
