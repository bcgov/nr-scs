import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setDateField } from '../common/authNav';
import { onScalerView } from '../../steps/scl/scalerRoutes';

/**
 * Page object for the new Create Scaler screen (route /scalers/create). All DOM selectors for scaler
 * create live here; steps call these methods. The form (components/Form/ScalerForm, mode="create") has a
 * core section plus a "Please select one of the following" choice between an Appointment section and an
 * Exam / Upgrade section (exactly one required — client-side XOR). The page's actions are nr-cbr's two,
 * beside the title: Cancel (leaves the way the user came) and Save. The ONLY write (POST /api/scalers)
 * fires from "Save"; on success the app navigates to /scalers/view/{licenceNo}.
 *
 * Field ids are the app's stable Carbon ids (ScalerForm/index.tsx): #clientNumber (the client type-ahead;
 * the location is pinned "00" and has no box of its own), #district (Reg/Dist select), #effective-date, #scaler-oath-taken; Appointment
 * section #appointment, #province-wide, #appointment-effective-date, #appointment-expiry-date; Exam
 * section #exam-upgrade, #completed-by. The Scaling/Waste licence-type checkboxes and Expiry Date are
 * EDIT-mode only (not present on Create — create always sends licenceTypes ['SCS']).
 */

export type ScalerCore = {
  clientNumber: string;
  district: string; // org-unit-no string, the #district option value
  effectiveDate: string; // YYYY-MM-DD
  oathTaken: string; // 'Yes' | 'No' (select label)
};

export type AppointmentInput = {
  appointmentType: string; // #appointment option label, e.g. 'Acting - Coastal'
  provinceWide: string; // 'Yes' | 'No'
  effectiveDate: string;
  expiryDate: string;
};

export type ExamInput = {
  examType: string; // #exam-upgrade option label, e.g. 'Acting Scaler Exam'
  completedBy: string;
};

export class ScalerCreatePage {
  readonly page: Page;
  readonly clientNumber: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    // The create form's Scaler (Client / Loc) field: a client type-ahead (Carbon combo box) whose input
    // keeps the old client box's id. It replaced the Client / Loc boxes and their Search button, whose
    // Client Search dialog put more `#clientNumber` inputs on the page; scoping to the real <form> keeps
    // this unambiguous should a dialog ever return. Typing a client number in full sets it (the location
    // is always 00); picking a suggestion does too.
    this.clientNumber = page.locator('form.scs__form #clientNumber');
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
  }

  /** Log in (mock IDIR) then client-side navigate to the create route so the in-memory session survives. */
  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/scalers/create');
    // Readiness: the client field is unique to the loaded create form (no guessed heading text).
    await expect(this.clientNumber).toBeVisible();
  }

  /** Apply only the provided core fields — a field left `undefined`/'' is not filled (the "missing" case). */
  async fillCore(values: Partial<ScalerCore>): Promise<void> {
    if (values.clientNumber) await this.clientNumber.fill(values.clientNumber);
    if (values.district) await this.page.selectOption('#district', values.district);
    if (values.effectiveDate) await setDateField(this.page, '#effective-date', values.effectiveDate);
    if (values.oathTaken) await this.page.selectOption('#scaler-oath-taken', { label: values.oathTaken });
  }

  async fillAppointment(appt: AppointmentInput): Promise<void> {
    await this.page.selectOption('#appointment', { label: appt.appointmentType });
    await this.page.selectOption('#province-wide', { label: appt.provinceWide });
    await setDateField(this.page, '#appointment-effective-date', appt.effectiveDate);
    if (appt.expiryDate) await setDateField(this.page, '#appointment-expiry-date', appt.expiryDate);
  }

  async fillExam(exam: ExamInput): Promise<void> {
    await this.page.selectOption('#exam-upgrade', { label: exam.examType });
    if (exam.completedBy) await setDateField(this.page, '#completed-by', exam.completedBy);
  }

  async clickSave(): Promise<void> {
    await this.saveButton.click();
  }

  /** Happy path: fill core + Appointment section, then Save. */
  async createWithAppointment(core: Partial<ScalerCore>, appt: AppointmentInput): Promise<void> {
    await this.fillCore(core);
    await this.fillAppointment(appt);
    await this.clickSave();
  }

  /** Happy path: fill core + Exam section, then Save. */
  async createWithExam(core: Partial<ScalerCore>, exam: ExamInput): Promise<void> {
    await this.fillCore(core);
    await this.fillExam(exam);
    await this.clickSave();
  }

  /**
   * The created scaler's licence number, read from the post-save redirect (/scalers/view/{licenceNo}).
   * Waits web-first for the navigation.
   */
  async createdLicenceNo(): Promise<string> {
    await expect(this.page).toHaveURL(onScalerView);
    const segs = new URL(this.page.url()).pathname.split('/').filter(Boolean);
    const no = segs[segs.length - 1];
    if (!no) throw new Error(`No scaler licence no in view URL: ${this.page.url()}`);
    return decodeURIComponent(no);
  }
}
