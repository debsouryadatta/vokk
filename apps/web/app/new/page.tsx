import Link from "next/link";
import { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "@vokk/shared/constants";
import { NewProjectForm } from "@/components/project/NewProjectForm";
import { APP_BRAND } from "@/lib/brand";

export default function NewProjectPage() {
  return (
    <main className="create-shell">
      <header className="create-topbar">
        <Link href="/" className="text-link">
          {APP_BRAND.name}
        </Link>
        <span>Autopilot setup</span>
      </header>
      <NewProjectForm presets={AUTO_EDIT_PRESETS} exportPresets={EXPORT_PRESETS} />
    </main>
  );
}
