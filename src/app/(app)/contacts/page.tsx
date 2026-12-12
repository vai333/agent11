import { Suspense } from "react";
import Contacts from "@/components/app/Contacts";

export const metadata = { title: "Inner Circle — Agent11" };

export default function Page() {
  return (
    <Suspense>
      <Contacts />
    </Suspense>
  );
}
