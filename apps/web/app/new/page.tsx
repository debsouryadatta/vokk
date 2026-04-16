import Link from "next/link";
import { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "@vokk/shared/constants";
import { NewProjectForm } from "@/components/project/NewProjectForm";

export default function NewProjectPage() {
  return (
    <main className="create-shell">
      <header className="create-topbar">
        <Link href="/" className="text-link">
          VOKK
        </Link>
        <span>New Short</span>
      </header>
      <NewProjectForm presets={AUTO_EDIT_PRESETS} exportPresets={EXPORT_PRESETS} />
    </main>
  );
}
