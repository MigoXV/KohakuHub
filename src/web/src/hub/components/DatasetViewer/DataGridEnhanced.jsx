import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  styleObject,
  display,
  each,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElDialog } = UI;
import "./DataGridEnhanced.css";
export default view(function Page_DataGridEnhanced({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    columns: {
      type: Array,
      required: true,
    },
    rows: {
      type: Array,
      required: true,
    },
    truncated: {
      type: Boolean,
      default: false,
    },
  });
  const emit = __emit;

  // Sorting
  const sortColumn = cell(null);
  const sortDirection = cell("asc");

  // Row detail
  const selectedRowIndex = cell(null);

  // Media modal
  const showMediaModal = cell(false);
  const modalMediaUrl = cell("");
  const modalMediaType = cell("image"); // "image" or "video"

  // Max cell length before truncation
  const MAX_CELL_LENGTH = 100;

  // Sorting logic (MUST be defined before virtual scrolling!)
  const sortedRows = derived(() => {
    if (!sortColumn.value) return props.rows;
    const colIndex = props.columns.indexOf(sortColumn.value);
    if (colIndex === -1) return props.rows;
    const sorted = [...props.rows].sort((a, b) => {
      const aVal = a[colIndex];
      const bVal = b[colIndex];

      // Handle null/undefined
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      // Numeric comparison
      if (typeof aVal === "number" && typeof bVal === "number") {
        return aVal - bVal;
      }

      // String comparison
      return String(aVal).localeCompare(String(bVal));
    });
    return sortDirection.value === "desc" ? sorted.reverse() : sorted;
  });

  // Simple infinite scroll - only adds rows, never removes
  const ROWS_PER_BATCH = 100;
  const displayedRowCount = cell(100);
  const displayedRows = derived(() => {
    return sortedRows.value.slice(0, displayedRowCount.value);
  });
  const hasMore = derived(() => {
    return displayedRowCount.value < sortedRows.value.length;
  });
  function handleScroll(event) {
    const element = event.target;
    const scrollBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;

    // Load more when within 200px of bottom
    if (scrollBottom < 200 && hasMore.value) {
      displayedRowCount.value = Math.min(
        displayedRowCount.value + ROWS_PER_BATCH,
        sortedRows.value.length,
      );
    }
  }

  // Toggle sort
  function toggleSort(column) {
    if (sortColumn.value === column) {
      sortDirection.value = sortDirection.value === "asc" ? "desc" : "asc";
    } else {
      sortColumn.value = column;
      sortDirection.value = "asc";
    }
    // Reset displayed count when sorting
    displayedRowCount.value = 100;
  }

  // Format cell value
  function formatValue(value) {
    if (value == null) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  // Check if cell is long
  function isCellLong(value) {
    const formatted = formatValue(value);
    return formatted.length > MAX_CELL_LENGTH;
  }

  // Truncate cell value
  function truncateValue(value) {
    const formatted = formatValue(value);
    if (formatted.length <= MAX_CELL_LENGTH) return formatted;
    return formatted.substring(0, MAX_CELL_LENGTH) + "...";
  }

  // Check if value is an image URL or base64
  function isImage(value) {
    if (!value) return false;
    const str = String(value);

    // Check for base64 image data URL
    if (str.startsWith("data:image/")) return true;

    // Check for HTTP(S) image URLs
    if (str.startsWith("http://") || str.startsWith("https://")) {
      const lowerStr = str.toLowerCase();
      const imageExtensions = [
        ".jpg",
        ".jpeg",
        ".png",
        ".gif",
        ".webp",
        ".bmp",
        ".svg",
        ".ico",
      ];
      return imageExtensions.some((ext) => lowerStr.includes(ext));
    }

    // Check for <binary> indicator from backend
    if (str.startsWith("<binary:") || str.startsWith("<large file:"))
      return false;
    return false;
  }

  // Check if value is a video URL
  function isVideo(value) {
    if (!value) return false;
    const str = String(value);

    // Check for HTTP(S) video URLs
    if (str.startsWith("http://") || str.startsWith("https://")) {
      const lowerStr = str.toLowerCase();
      const videoExtensions = [".mp4", ".webm", ".ogg", ".mov", ".avi", ".mkv"];
      return videoExtensions.some((ext) => lowerStr.includes(ext));
    }
    return false;
  }

  // Get image/video URL
  function getMediaUrl(value) {
    const str = String(value);
    if (str.startsWith("data:image/")) return str;
    if (str.startsWith("http://") || str.startsWith("https://")) return str;
    // If it's base64 without prefix, add it
    if (str.length > 100 && !str.includes(" ")) {
      return `data:image/png;base64,${str}`;
    }
    return null;
  }

  // Toggle row detail
  function toggleRowDetail(index) {
    if (selectedRowIndex.value === index) {
      selectedRowIndex.value = null;
      emit("row-selected", null);
    } else {
      selectedRowIndex.value = index;
      emit("row-selected", index);
    }
  }

  // Open media in modal
  function openMediaModal(value, type) {
    modalMediaUrl.value = getMediaUrl(value);
    modalMediaType.value = type;
    showMediaModal.value = true;
  }

  // Close media modal
  function closeMediaModal() {
    showMediaModal.value = false;
    modalMediaUrl.value = "";
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get sortColumn() {
        return sortColumn;
      },
      get sortDirection() {
        return sortDirection;
      },
      get selectedRowIndex() {
        return selectedRowIndex;
      },
      get showMediaModal() {
        return showMediaModal;
      },
      get modalMediaUrl() {
        return modalMediaUrl;
      },
      get modalMediaType() {
        return modalMediaType;
      },
      get MAX_CELL_LENGTH() {
        return MAX_CELL_LENGTH;
      },
      get sortedRows() {
        return sortedRows;
      },
      get ROWS_PER_BATCH() {
        return ROWS_PER_BATCH;
      },
      get displayedRowCount() {
        return displayedRowCount;
      },
      get displayedRows() {
        return displayedRows;
      },
      get hasMore() {
        return hasMore;
      },
      get handleScroll() {
        return handleScroll;
      },
      get toggleSort() {
        return toggleSort;
      },
      get formatValue() {
        return formatValue;
      },
      get isCellLong() {
        return isCellLong;
      },
      get truncateValue() {
        return truncateValue;
      },
      get isImage() {
        return isImage;
      },
      get isVideo() {
        return isVideo;
      },
      get getMediaUrl() {
        return getMediaUrl;
      },
      get toggleRowDetail() {
        return toggleRowDetail;
      },
      get openMediaModal() {
        return openMediaModal;
      },
      get closeMediaModal() {
        return closeMediaModal;
      },
    },
    __props,
    {
      $router,
      $route,
      $refs,
    },
  );
  return () => (
    <>
      <div data-re8be4873={""} className={classes("data-grid-enhanced")}>
        {_ctx.truncated ? (
          <div
            data-re8be4873={""}
            className={classes(
              "warning p-3 bg-yellow-50 dark:bg-yellow-900/20 border-b border-yellow-200 dark:border-yellow-700",
            )}
          >
            <span
              data-re8be4873={""}
              className={classes("text-yellow-800 dark:text-yellow-200")}
            >
              {" Showing first "}
              {display(_ctx.rows.length)}
              {" rows. File contains more data. "}
            </span>
          </div>
        ) : null}
        <div
          data-re8be4873={""}
          className={classes("table-wrapper overflow-auto")}
          onScroll={_ctx.handleScroll}
          style={styleObject("max-height: 600px")}
        >
          <table
            data-re8be4873={""}
            className={classes("data-table w-full border-collapse")}
          >
            <thead
              data-re8be4873={""}
              className={classes(
                "sticky top-0 bg-gray-50 dark:bg-gray-800 z-10",
              )}
            >
              <tr data-re8be4873={""}>
                <th
                  data-re8be4873={""}
                  className={classes(
                    "column-header px-2 py-3 text-left text-sm font-semibold border-b-2 border-gray-200 dark:border-gray-700",
                  )}
                  style={styleObject("width: 40px")}
                >
                  {" # "}
                </th>
                <>
                  {each(
                    _ctx.columns,
                    (column, ___index) => (
                      <th
                        data-re8be4873={""}
                        key={column}
                        className={classes(
                          "column-header px-4 py-3 text-left text-sm font-semibold border-b-2 border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700",
                        )}
                        onClick={(_$event) => {
                          _ctx.toggleSort(column);
                        }}
                      >
                        <div
                          data-re8be4873={""}
                          className={classes("flex items-center gap-2")}
                        >
                          <span data-re8be4873={""}>{display(column)}</span>
                          {_ctx.sortColumn === column ? (
                            <span
                              data-re8be4873={""}
                              className={classes(
                                "sort-indicator text-blue-500",
                              )}
                            >
                              {display(
                                _ctx.sortDirection === "asc" ? "↑" : "↓",
                              )}
                            </span>
                          ) : null}
                        </div>
                      </th>
                    ),
                    undefined,
                  )}
                </>
              </tr>
            </thead>
            <tbody data-re8be4873={""}>
              <>
                {each(
                  _ctx.displayedRows,
                  (row, index) => (
                    <tr
                      data-re8be4873={""}
                      key={index}
                      className={classes([
                        "hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer",
                        {
                          "bg-blue-50 dark:bg-blue-900/20":
                            _ctx.selectedRowIndex === index,
                        },
                      ])}
                      onClick={(_$event) => {
                        _ctx.toggleRowDetail(index);
                      }}
                    >
                      <td
                        data-re8be4873={""}
                        className={classes(
                          "cell px-2 py-2 text-xs text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700",
                        )}
                      >
                        {display(index + 1)}
                      </td>
                      <>
                        {each(
                          row,
                          (value, colIndex) => (
                            <td
                              data-re8be4873={""}
                              key={colIndex}
                              className={classes([
                                "cell px-4 py-2 text-sm border-b border-gray-200 dark:border-gray-700",
                                {
                                  "text-blue-600 dark:text-blue-400":
                                    _ctx.isCellLong(value),
                                },
                              ])}
                            >
                              {_ctx.isImage(value) ? (
                                <div
                                  data-re8be4873={""}
                                  className={classes("flex items-center gap-2")}
                                >
                                  <img
                                    data-re8be4873={""}
                                    src={_ctx.getMediaUrl(value)}
                                    alt={"Thumbnail"}
                                    className={classes(
                                      "w-16 h-16 object-cover rounded border border-gray-300 dark:border-gray-600 cursor-pointer hover:opacity-80",
                                    )}
                                    onClick={withEvent(
                                      (_$event) => {
                                        _ctx.openMediaModal(value, "image");
                                      },
                                      ["stop"],
                                    )}
                                  />
                                  <span
                                    data-re8be4873={""}
                                    className={classes(
                                      "text-xs text-gray-500 truncate max-w-[100px]",
                                    )}
                                    title={String(value)}
                                  >
                                    {display(String(value).split("/").pop())}
                                  </span>
                                </div>
                              ) : _ctx.isVideo(value) ? (
                                <div
                                  data-re8be4873={""}
                                  className={classes("flex items-center gap-2")}
                                >
                                  <div
                                    data-re8be4873={""}
                                    className={classes(
                                      "w-16 h-16 flex items-center justify-center bg-gray-200 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600 cursor-pointer hover:opacity-80",
                                    )}
                                    onClick={withEvent(
                                      (_$event) => {
                                        _ctx.openMediaModal(value, "video");
                                      },
                                      ["stop"],
                                    )}
                                  >
                                    <div
                                      data-re8be4873={""}
                                      className={classes(
                                        "i-carbon-play-filled text-2xl text-gray-600 dark:text-gray-400",
                                      )}
                                    ></div>
                                  </div>
                                  <span
                                    data-re8be4873={""}
                                    className={classes(
                                      "text-xs text-gray-500 truncate max-w-[100px]",
                                    )}
                                    title={String(value)}
                                  >
                                    {display(String(value).split("/").pop())}
                                  </span>
                                </div>
                              ) : (
                                <span data-re8be4873={""}>
                                  {display(_ctx.truncateValue(value))}
                                </span>
                              )}
                            </td>
                          ),
                          undefined,
                        )}
                      </>
                    </tr>
                  ),
                  undefined,
                )}
              </>
            </tbody>
          </table>
        </div>
        {_ctx.hasMore ? (
          <div
            data-re8be4873={""}
            className={classes(
              "p-3 text-center border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800",
            )}
          >
            <div
              data-re8be4873={""}
              className={classes("text-xs text-gray-600 dark:text-gray-400")}
            >
              {" Showing "}
              {display(_ctx.displayedRowCount)}
              {" of "}
              {display(_ctx.sortedRows.length)}
              {" rows - scroll down for more "}
            </div>
          </div>
        ) : null}
        {_ctx.rows.length === 0 ? (
          <div
            data-re8be4873={""}
            className={classes(
              "empty-state p-8 text-center text-gray-600 dark:text-gray-400",
            )}
          >
            {" No rows to display "}
          </div>
        ) : null}
        <ElDialog
          data-re8be4873={""}
          modelValue={_ctx.showMediaModal ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showMediaModal = $event;
          }}
          width={"90%"}
          top={"5vh"}
          onClose={_ctx.closeMediaModal}
          slots={{
            header: (__slot) => (
              <>
                <div
                  data-re8be4873={""}
                  className={classes("flex items-center justify-between")}
                >
                  <span
                    data-re8be4873={""}
                    className={classes("text-lg font-semibold")}
                  >
                    {display(
                      _ctx.modalMediaType === "image"
                        ? "Image Preview"
                        : "Video Preview",
                    )}
                  </span>
                </div>
              </>
            ),
          }}
        >
          <div
            data-re8be4873={""}
            className={classes("media-container")}
            style={styleObject("max-height: 70vh; overflow: auto")}
          >
            {_ctx.modalMediaType === "image" ? (
              <div data-re8be4873={""} className={classes("text-center")}>
                <img
                  data-re8be4873={""}
                  src={_ctx.modalMediaUrl}
                  alt={"Full size preview"}
                  className={classes(
                    "max-w-full h-auto object-contain mx-auto",
                  )}
                  style={styleObject("max-height: 65vh")}
                />
              </div>
            ) : _ctx.modalMediaType === "video" ? (
              <div data-re8be4873={""} className={classes("text-center")}>
                <video
                  data-re8be4873={""}
                  src={_ctx.modalMediaUrl}
                  controls={true}
                  className={classes("max-w-full h-auto mx-auto")}
                  style={styleObject("max-height: 65vh")}
                >
                  {" Your browser does not support the video tag. "}
                </video>
              </div>
            ) : null}
          </div>
          <div
            data-re8be4873={""}
            className={classes(
              "mt-3 p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700",
            )}
          >
            <div
              data-re8be4873={""}
              className={classes(
                "text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1",
              )}
            >
              {" URL: "}
            </div>
            <div
              data-re8be4873={""}
              className={classes(
                "text-xs font-mono text-gray-900 dark:text-gray-100 break-all",
              )}
            >
              {display(_ctx.modalMediaUrl)}
            </div>
          </div>
        </ElDialog>
      </div>
    </>
  );
});
