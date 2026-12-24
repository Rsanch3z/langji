# -*- coding: utf-8 -*-
# Copyright 2025 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
from __future__ import annotations

from typing import MutableMapping, MutableSequence

import proto  # type: ignore

from cloudsdk.google.protobuf import duration_pb2  # type: ignore


__protobuf__ = proto.module(
    package='google.cloud.aiplatform.v1',
    manifest={
        'DocumentMediaMetadata',
        'SpreadsheetMetadata',
        'AudioMetadata',
    },
)


class DocumentMediaMetadata(proto.Message):
    r"""Metadata describes the input document content. Set this in
    ``Part.document_metadata`` or
    ``FunctionResponsePart.document_metadata`` when ``inline_data`` or
    ``file_data`` contains a document to configure static document
    preprocessing.


    .. _oneof: https://proto-plus-python.readthedocs.io/en/stable/fields.html#oneofs-mutually-exclusive-fields

    Attributes:
        start_page (int):
            Optional. 1-indexed inclusive start page.

            This field is a member of `oneof`_ ``_start_page``.
        end_page (int):
            Optional. 1-indexed inclusive end page.

            This field is a member of `oneof`_ ``_end_page``.
        content_layers (MutableSequence[googlecloudsdk.generated_clients.gapic_clients.aiplatform_v1.types.DocumentMediaMetadata.ContentLayer]):
            Optional. Content layers to return. If empty, defaults to
            [PAGE_IMAGE] when DocumentMediaMetadata is set. When
            DocumentMediaMetadata is not set, default document
            processing is used (for example, page images for PDFs).
    """
    class ContentLayer(proto.Enum):
        r"""Content layers that can be extracted from a document.

        Values:
            CONTENT_LAYER_UNSPECIFIED (0):
                Default value.
            PAGE_IMAGE (1):
                Rendered page images.
            PAGE_TEXT (2):
                Extracted page text.
        """
        CONTENT_LAYER_UNSPECIFIED = 0
        PAGE_IMAGE = 1
        PAGE_TEXT = 2

    start_page: int = proto.Field(
        proto.INT32,
        number=1,
        optional=True,
    )
    end_page: int = proto.Field(
        proto.INT32,
        number=2,
        optional=True,
    )
    content_layers: MutableSequence[ContentLayer] = proto.RepeatedField(
        proto.ENUM,
        number=3,
        enum=ContentLayer,
    )


class SpreadsheetMetadata(proto.Message):
    r"""Metadata describes the input spreadsheet content. Set this in
    ``Part.spreadsheet_metadata`` or
    ``FunctionResponsePart.spreadsheet_metadata`` when ``inline_data``
    or ``file_data`` contains a spreadsheet to configure static
    spreadsheet preprocessing.


    .. _oneof: https://proto-plus-python.readthedocs.io/en/stable/fields.html#oneofs-mutually-exclusive-fields

    Attributes:
        visible_cells (str):
            Optional. The range of cells to extract, in
            A1 notation (e.g. "A1:D10"). If not set, the
            full occupied area of the sheet is used.

            This field is a member of `oneof`_ ``_visible_cells``.
        sheet_index (int):
            Optional. The 1-indexed index of the sheet to
            extract, in workbook order. If not set, all
            sheets are extracted.

            This field is a member of `oneof`_ ``_sheet_index``.
        content_layers (MutableSequence[googlecloudsdk.generated_clients.gapic_clients.aiplatform_v1.types.SpreadsheetMetadata.ContentLayer]):
            Optional. Content layers to return. If empty, defaults to
            [DATA, FORMULAS] when SpreadsheetMetadata is set.
    """
    class ContentLayer(proto.Enum):
        r"""Content layers that can be extracted from a spreadsheet.

        Values:
            CONTENT_LAYER_UNSPECIFIED (0):
                Default value.
            DATA (1):
                Cell values, merges, and formats.
            FORMULAS (2):
                Formula expressions and their computed
                results.
            VISUAL (3):
                A rendered image of the sheet.
        """
        CONTENT_LAYER_UNSPECIFIED = 0
        DATA = 1
        FORMULAS = 2
        VISUAL = 3

    visible_cells: str = proto.Field(
        proto.STRING,
        number=1,
        optional=True,
    )
    sheet_index: int = proto.Field(
        proto.INT32,
        number=2,
        optional=True,
    )
    content_layers: MutableSequence[ContentLayer] = proto.RepeatedField(
        proto.ENUM,
        number=3,
        enum=ContentLayer,
    )


class AudioMetadata(proto.Message):
    r"""Metadata describes the input audio content. Set this in
    ``Part.audio_metadata`` or ``FunctionResponsePart.audio_metadata``
    when ``inline_data`` or ``file_data`` contains audio to configure
    static audio preprocessing.

    Attributes:
        start_offset (google.protobuf.duration_pb2.Duration):
            Optional. The start offset of the audio,
            relative to the start of the audio stream.
        end_offset (google.protobuf.duration_pb2.Duration):
            Optional. The end offset of the audio,
            relative to the start of the audio stream.
    """

    start_offset: duration_pb2.Duration = proto.Field(
        proto.MESSAGE,
        number=1,
        message=duration_pb2.Duration,
    )
    end_offset: duration_pb2.Duration = proto.Field(
        proto.MESSAGE,
        number=2,
        message=duration_pb2.Duration,
    )


__all__ = tuple(sorted(__protobuf__.manifest))
