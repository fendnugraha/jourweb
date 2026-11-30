import MainContent from "../main";
import NotificationsContent from "./NotificationsContent";

export const metadata = {
    title: "Notifikasi | Jour BRILink",
    description: "Pusat notifikasi sistem Jour AgenBRILink",
};

export default function NotificationsPage() {
    return (
        <MainContent headerTitle="Notifications">
            <NotificationsContent />
        </MainContent>
    );
}
