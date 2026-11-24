import { Suspense } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { WorkspaceNav } from "@/components/app/workspace-nav";
import { TaskBell } from "@/components/app/task-bell";
import { ViewerMenu } from "@/components/app/viewer-menu";

/** Authenticated app shell: glass top bar and glass sidebar over solid content. */
export default function WorkspaceLayout({ children }: LayoutProps<"/workspace">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="glass sticky top-0 z-40 flex h-14 items-center gap-4 px-4 sm:px-6">
        <BrandMark href="/workspace" />
        <div className="ml-auto flex items-center gap-1.5">
          <Suspense fallback={null}>
            <TaskBell />
          </Suspense>
          <Suspense fallback={<span className="size-8 animate-pulse rounded-full bg-fill-1" />}>
            <ViewerMenu />
          </Suspense>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="glass sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[260px] shrink-0 overflow-y-auto p-4 lg:block">
          <Suspense>
            <WorkspaceNav />
          </Suspense>
        </aside>
        <main id="main" className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:py-10">
          <div className="mx-auto max-w-5xl">
            <div className="mb-8 lg:hidden">
              <Suspense>
                <WorkspaceNav variant="tabs" />
              </Suspense>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
