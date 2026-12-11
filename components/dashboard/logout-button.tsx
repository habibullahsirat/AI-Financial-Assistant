import { logoutAction } from "@/app/actions/auth";

export function LogoutButton() {
  return <form action={logoutAction}><button className="logout-button">Sign out</button></form>;
}
