import type { ComponentProps } from 'react';

const MODAL_CLASS =
  'pointer-events-auto fixed inset-x-0 top-auto bottom-0 mx-auto m-0 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink shadow-xl backdrop:bg-black/40 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-xl';

export default function MonitoringDialog(props: Omit<ComponentProps<'dialog'>, 'className'>) {
  return <dialog {...props} className={MODAL_CLASS} />;
}
