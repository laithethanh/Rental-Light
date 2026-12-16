import { Button } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { ListingWizard } from "../components/listings/listing-wizard";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock } from "../components/ui/states";
import { ApiError } from "../lib/errors";

export function ListingWizardPage() {
  const { listingId } = useParams();
  const navigate = useNavigate();

  if (listingId === undefined) {
    return <ListingWizard listingId={null} />;
  }

  const parsed = Number(listingId);
  const valid =
    /^[1-9]\d*$/.test(listingId) &&
    Number.isSafeInteger(parsed) &&
    parsed > 0;

  if (!valid) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Chỉnh sửa tin đăng"
          eyebrow="Tin đăng cho thuê"
          breadcrumbs={[
            { label: "Tin đăng", to: "/listings" },
            { label: "Chỉnh sửa" },
          ]}
        />
        <ErrorBlock
          title="Không thể mở tin đăng"
          error={new ApiError(400, "Mã tin đăng không hợp lệ.")}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/listings")}
              leftIcon={
                <ArrowLeft className="size-3.5" strokeWidth={1.9} aria-hidden />
              }
            >
              Quay lại danh sách
            </Button>
          }
        />
      </div>
    );
  }

  return <ListingWizard key={parsed} listingId={parsed} />;
}
