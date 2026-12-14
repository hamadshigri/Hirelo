import { AuthCard } from "@/components/ui/AuthCard";

export default function LoginForm({ mode = "login" }) {
  return <AuthCard mode={mode} />;
}
