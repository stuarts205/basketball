import React from "react";
import { AdminMenu } from "./admin-menu";
import { CfpAdminMenu } from "./cfp-admin-menu";

// A page's title and subtitle, styled to stand out on the court background,
// with optional controls on the right of the same row (they wrap underneath
// on narrow screens). The super admin's simulation menu ends the row: the
// basketball one by default, the playoff's on the CFP pages, whose dark turf
// takes light text.
export const PageHeader = ({
  title,
  subtitle,
  actions,
  adminMenu = "basketball",
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  adminMenu?: "basketball" | "cfp";
}) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
    <div
      className={`flex min-w-0 gap-3 ${adminMenu === "cfp" ? "[text-shadow:0_1px_2px_rgb(0_0_0/0.35)]" : "[text-shadow:0_1px_0_rgb(255_255_255/0.7)]"}`}
    >
      <div aria-hidden className="w-1.5 shrink-0 rounded-full bg-ball-500" />
      <div className="min-w-0">
        <h1
          className={`text-3xl font-black tracking-tight sm:text-4xl ${adminMenu === "cfp" ? "text-white" : "text-sideline-900"}`}
        >
          {title}
        </h1>
        {subtitle && (
          <p
            className={`mt-1 text-base font-semibold ${adminMenu === "cfp" ? "text-white" : "text-gray-700"}`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3 empty:hidden">
      {actions}
      {adminMenu === "cfp" ? <CfpAdminMenu /> : <AdminMenu />}
    </div>
  </div>
);
