export type BlogEditorialProfile = Readonly<{
  name: string;
  designation: string;
  biography: string;
}>;

// Approved attribution format only. This is not an author record or article approval.
export const blogEditorialProfile: BlogEditorialProfile = Object.freeze({
  name: "Kerthana",
  designation: "Founder of Career Alerts",
  biography:
    "Kerthana is the founder of Career Alerts, a career resource platform focused on job opportunities, career guidance and professional development for job seekers.",
});
