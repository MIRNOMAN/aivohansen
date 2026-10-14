import { redirect } from "next/navigation";

// The prototype lives at /map-lab (same route as in the real project, so the files merge back unchanged).
export default function Home() {
  redirect("/map-lab");
}
