import { TraceSheet } from '../assistant/assistant.tsx';
import { DiagnoseSheet } from '../client/diagnose.tsx';
import {
  ClientSheet,
  FeedbackSheet,
  InboxSheet,
  RolesSheet,
} from '../client/review.tsx';
import { ClipReviewSheet, ClipSheet } from '../film/clip-sheets.tsx';
import {
  GuideSheet,
  ImportSheet,
  IntakeReviewSheet,
  MappingSheet,
  WithdrawSheet,
} from '../intake/sheets.tsx';
import { NoteSheet, TermSheet } from '../knowledge/pages.tsx';
import {
  ComparisonSheet,
  CreatorSheet,
  ReferenceSheet,
  SeatSheet,
  VerifySheet,
} from '../lineup/creator-sheets.tsx';
import { FiltersSheet } from '../lineup/match.tsx';
import { PlansSheet, ProposalSheet, ReviewSheet } from '../lineup/roster.tsx';
import {
  ApplicationsSheet,
  AppliedSheet,
  ApplySheet,
  DealSheet,
  MessageSheet,
  PickDealSheet,
  ProfileSheet,
  RejectApplicationSheet,
  ReverseSheet,
} from '../people/sheets.tsx';
import {
  CallsheetSheet,
  FreeformSheet,
  HistorySheet,
  ProjectSheet,
  ProjectsSheet,
  TaskSheet,
} from '../projects/editors.tsx';
import { Button, CloseButton } from '../shared/elements.tsx';
import { Area } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import type { Sheet as SheetState } from '../state/studio.ts';
import {
  PeopleImportSheet,
  PersonFormSheet,
  PersonSheet,
} from '../people/person-sheets.tsx';
import { HuntPlanSheet } from '../tasks/hunt.tsx';
import { JobSheet } from '../tasks/job-sheet.tsx';
import { PermissionsSheet } from '../tasks/ledger.tsx';

import { AccountSheet } from './account.tsx';
import { MoreSheet } from './navigation.tsx';

/** 每种弹窗对应的组件。key 让换了对象的表单重新开始填写。 */
export function OpenSheet({ sheet: x }: { sheet: SheetState }) {
  switch (x.kind) {
    case 'job':
      return <JobSheet key={x.id} id={x.id} />;
    case 'huntPlan':
      return <HuntPlanSheet job={x.job} run={x.run} />;
    case 'permissions':
      return <PermissionsSheet />;
    case 'more':
      return <MoreSheet />;
    case 'creator':
      return <CreatorSheet key={x.id} id={x.id} part={x.part} />;
    case 'seat':
      return <SeatSheet id={x.id} />;
    case 'comparison':
      return <ComparisonSheet />;
    case 'verify':
      return <VerifySheet key={x.id} id={x.id} />;
    case 'term':
      return <TermSheet key={x.code} code={x.code} />;
    case 'projects':
      return <ProjectsSheet />;
    case 'project':
      return <ProjectSheet edit={x.edit} brief={x.brief} />;
    case 'task':
      return (
        <TaskSheet
          key={x.index + x.initial.title}
          index={x.index}
          initial={x.initial}
          pitch={x.pitch}
        />
      );
    case 'freeform':
      return <FreeformSheet key={x.type + x.arg} type={x.type} arg={x.arg} />;
    case 'filters':
      return <FiltersSheet />;
    case 'history':
      return <HistorySheet />;
    case 'proposal':
      return <ProposalSheet />;
    case 'callsheet':
      return <CallsheetSheet index={x.index} />;
    case 'reference':
      return <ReferenceSheet />;
    case 'review':
      return <ReviewSheet />;
    case 'trace':
      return <TraceSheet />;
    case 'copy':
      return (
        <Sheet title={x.title} foot={<CloseButton>完成</CloseButton>}>
          <Area label="请复制文本" rows={6} readOnly value={x.text} />
        </Sheet>
      );
    case 'confirm':
      return (
        <Sheet
          title={x.title}
          size="compact"
          foot={
            <>
              <CloseButton />
              <Button kind="primary" onClick={x.run}>
                {x.label}
              </Button>
            </>
          }
        >
          <p>{x.text}</p>
        </Sheet>
      );
    case 'clip':
      return <ClipSheet />;
    case 'clipReview':
      return (
        <ClipReviewSheet
          key={x.verdict}
          verdict={x.verdict}
          from={x.from}
          to={x.to}
        />
      );
    case 'account':
      return <AccountSheet />;
    case 'roles':
      return <RolesSheet />;
    case 'profile':
      return <ProfileSheet key={x.id} id={x.id} index={x.index} tab={x.tab} />;
    case 'diagnose':
      return <DiagnoseSheet text={x.text} />;
    case 'plans':
      return <PlansSheet strategy={x.strategy} cap={x.cap} omit={x.omit} />;
    case 'pickDeal':
      return <PickDealSheet />;
    case 'deal':
      return <DealSheet key={x.id} id={x.id} />;
    case 'message':
      return <MessageSheet key={x.id} id={x.id} />;
    case 'apply':
      return <ApplySheet key={x.id + '|' + x.form} id={x.id} form={x.form} />;
    case 'applied':
      return <AppliedSheet />;
    case 'applications':
      return <ApplicationsSheet />;
    case 'rejectApplication':
      return <RejectApplicationSheet form={x.form} />;
    case 'client':
      return <ClientSheet />;
    case 'feedback':
      return <FeedbackSheet task={x.task} verdict={x.verdict} />;
    case 'inbox':
      return <InboxSheet />;
    case 'note':
      return <NoteSheet />;
    case 'reverse':
      return <ReverseSheet id={x.id} />;
    case 'intakeImport':
      return <ImportSheet src={x.src} raw={x.raw} captured={x.captured} />;
    case 'intakeMapping':
      return <MappingSheet />;
    case 'person':
      return <PersonSheet key={x.id} id={x.id} />;
    case 'personForm':
      return <PersonFormSheet key={x.form} id={x.id} form={x.form} />;
    case 'peopleImport':
      return <PeopleImportSheet />;
    case 'intakeReview':
      return <IntakeReviewSheet key={x.index} index={x.index} />;
    case 'intakeGuide':
      return <GuideSheet />;
    case 'intakeWithdraw':
      return <WithdrawSheet />;
  }
}
