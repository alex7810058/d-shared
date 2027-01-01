namespace DSP.Visualizers
{
    partial class OrbitsForm
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
			System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(OrbitsForm));
			System.Windows.Forms.Label labelTimeTo;
			System.Windows.Forms.Label labelTime;
			System.Windows.Forms.Label labelHarmonics;
			System.Windows.Forms.Label labelSpinFreq;
			System.Windows.Forms.Label labelHarmonicsTo;
			System.Windows.Forms.Label labelPeriod;
			System.Windows.Forms.Label labelFreq;
			System.Windows.Forms.Label labelFreqTo;
			this.panelAddition = new System.Windows.Forms.Panel();
			this.chbHarmonics = new System.Windows.Forms.CheckBox();
			this.chbFixWindow = new System.Windows.Forms.CheckBox();
			this.numFreqTo = new System.Windows.Forms.NumericUpDown();
			this.numFreqFrom = new System.Windows.Forms.NumericUpDown();
			this.numTimeTo = new System.Windows.Forms.NumericUpDown();
			this.numTimeFrom = new System.Windows.Forms.NumericUpDown();
			this.numSpinFreq = new System.Windows.Forms.NumericUpDown();
			this.numHarmTo = new System.Windows.Forms.NumericUpDown();
			this.numHarmFrom = new System.Windows.Forms.NumericUpDown();
			this.numPeriod = new System.Windows.Forms.NumericUpDown();
			this.panelHarmonics = new System.Windows.Forms.Panel();
			labelTimeTo = new System.Windows.Forms.Label();
			labelTime = new System.Windows.Forms.Label();
			labelHarmonics = new System.Windows.Forms.Label();
			labelSpinFreq = new System.Windows.Forms.Label();
			labelHarmonicsTo = new System.Windows.Forms.Label();
			labelPeriod = new System.Windows.Forms.Label();
			labelFreq = new System.Windows.Forms.Label();
			labelFreqTo = new System.Windows.Forms.Label();
			this.panelMain.SuspendLayout();
			this.panelAcsSeriesList.SuspendLayout();
			this.panelMarkerPoints.SuspendLayout();
			this.panelAddition.SuspendLayout();
			((System.ComponentModel.ISupportInitialize)(this.numFreqTo)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numFreqFrom)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numTimeTo)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numTimeFrom)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numSpinFreq)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numHarmTo)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numHarmFrom)).BeginInit();
			((System.ComponentModel.ISupportInitialize)(this.numPeriod)).BeginInit();
			this.panelHarmonics.SuspendLayout();
			this.SuspendLayout();
			// 
			// labelTitle
			// 
			this.labelTitle.Size = new System.Drawing.Size(51, 15);
			this.labelTitle.Text = "Орбита";
			// 
			// chart
			// 
			// 
			// 
			// 
			this.chart.Aspect.Chart3DPercent = 0;
			this.chart.Aspect.Elevation = 360;
			this.chart.Aspect.ElevationFloat = 360D;
			this.chart.Aspect.Perspective = 0;
			this.chart.Aspect.Rotation = 360;
			this.chart.Aspect.RotationFloat = 360D;
			this.chart.Aspect.ZOffset = 0D;
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Axes.Bottom.MaximumOffset = 5;
			this.chart.Axes.Bottom.MinimumOffset = 5;
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Axes.Left.Labels.ValueFormat = "#,##0.#####";
			this.chart.Axes.Left.MaximumOffset = 5;
			this.chart.Axes.Left.MinimumOffset = 5;
			// 
			// 
			// 
			this.chart.Axes.Right.Visible = false;
			// 
			// 
			// 
			this.chart.Axes.Top.Visible = false;
			// 
			// 
			// 
			this.chart.Header.AdjustFrame = false;
			// 
			// 
			// 
			this.chart.Header.Brush.Visible = false;
			this.chart.Header.Lines = new string[] {
        ""};
			// 
			// 
			// 
			this.chart.Header.Pen.Visible = false;
			this.chart.Header.Transparent = false;
			this.chart.Header.Visible = false;
			// 
			// 
			// 
			this.chart.Legend.LegendStyle = Steema.TeeChart.LegendStyles.Series;
			// 
			// 
			// 
			this.chart.Legend.Shadow.Visible = false;
			// 
			// 
			// 
			this.chart.Legend.Symbol.Visible = false;
			this.chart.Legend.Visible = false;
			this.chart.Location = new System.Drawing.Point(0, 58);
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Panel.Bevel.Outer = Steema.TeeChart.Drawing.BevelStyles.None;
			// 
			// 
			// 
			this.chart.Panel.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))));
			this.chart.Panel.Brush.Solid = false;
			this.chart.Panel.MarginBottom = 10D;
			this.chart.Panel.MarginLeft = 10D;
			this.chart.Panel.MarginRight = 10D;
			this.chart.Panel.MarginTop = 10D;
			this.chart.Panel.MarginUnits = Steema.TeeChart.PanelMarginUnits.Pixels;
			// 
			// 
			// 
			this.chart.Panel.Pen.Visible = true;
			this.chart.Panel.Pen.Width = 0;
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Panel.Shadow.Brush.Visible = false;
			this.chart.Size = new System.Drawing.Size(704, 151);
			// 
			// 
			// 
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Walls.Back.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
			// 
			// 
			// 
			this.chart.Walls.Back.Pen.Visible = false;
			// 
			// 
			// 
			this.chart.Walls.Bottom.Visible = false;
			// 
			// 
			// 
			this.chart.Walls.Left.Visible = false;
			// 
			// 
			// 
			// 
			// 
			// 
			this.chart.Zoom.Brush.Visible = false;
			// 
			// 
			// 
			this.chart.Zoom.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
			this.chart.AfterDraw += new Steema.TeeChart.PaintChartEventHandler(this.chartResult_AfterDraw);
			// 
			// cursorMouse
			// 
			// 
			// 
			// 
			this.cursorMouse.Pen.Color = System.Drawing.Color.Red;
			this.cursorMouse.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Default;
			// 
			// panelMain
			// 
			this.panelMain.Controls.Add(this.panelAddition);
			this.panelMain.Controls.Add(this.panelHarmonics);
			this.panelMain.Size = new System.Drawing.Size(704, 209);
			this.panelMain.Controls.SetChildIndex(this.panelMarkerPoints, 0);
			this.panelMain.Controls.SetChildIndex(this.chart, 0);
			this.panelMain.Controls.SetChildIndex(this.panelAcsSeriesList, 0);
			this.panelMain.Controls.SetChildIndex(this.panelHarmonics, 0);
			this.panelMain.Controls.SetChildIndex(this.panelAddition, 0);
			// 
			// chbSettings
			// 
			this.chbSettings.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.chbSettings.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.chbSettings.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.chbSettings, "Панель инструментов");
			this.chbSettings.Click += new System.EventHandler(this.btSettings_Click);
			// 
			// tbMouseX
			// 
			this.tbMouseX.Text = "0";
			// 
			// tbMouseY
			// 
			this.tbMouseY.Text = "0";
			// 
			// cursorKeyboard
			// 
			this.cursorKeyboard.HorizSize = 0;
			this.cursorKeyboard.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Default;
			// 
			// cursorFixed
			// 
			this.cursorFixed.HorizSize = 0;
			// 
			// 
			// 
			this.cursorFixed.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
			this.cursorFixed.SnapStyle = Steema.TeeChart.Tools.SnapStyle.Default;
			// 
			// panelAcsSeriesList
			// 
			this.panelAcsSeriesList.Location = new System.Drawing.Point(205, 135);
			// 
			// imgColors
			// 
			this.imgColors.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgColors.ImageStream")));
			this.imgColors.Images.SetKeyName(0, "");
			this.imgColors.Images.SetKeyName(1, "");
			this.imgColors.Images.SetKeyName(2, "");
			this.imgColors.Images.SetKeyName(3, "");
			this.imgColors.Images.SetKeyName(4, "");
			// 
			// rbFillingColor
			// 
			this.rbFillingColor.Enabled = false;
			this.rbFillingColor.FlatAppearance.BorderSize = 0;
			this.rbFillingColor.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.rbFillingColor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.rbFillingColor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.rbFillingColor, "Заливка цветом");
			// 
			// rbLookCascade
			// 
			this.rbLookCascade.Enabled = false;
			this.rbLookCascade.FlatAppearance.BorderSize = 0;
			this.rbLookCascade.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.rbLookCascade.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.rbLookCascade.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.rbLookCascade, "Трехмерный вид");
			// 
			// rbMarkerBand1
			// 
			this.rbMarkerBand1.Enabled = false;
			this.rbMarkerBand1.FlatAppearance.BorderSize = 0;
			this.rbMarkerBand1.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.rbMarkerBand1.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.rbMarkerBand1.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.rbMarkerBand1, "Полоса 1");
			// 
			// rbMarkerRow
			// 
			this.rbMarkerRow.Enabled = false;
			this.rbMarkerRow.FlatAppearance.BorderSize = 0;
			this.rbMarkerRow.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.rbMarkerRow.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.rbMarkerRow.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.rbMarkerRow, "Ряды");
			// 
			// rbMarkerBand2
			// 
			this.rbMarkerBand2.Enabled = false;
			this.rbMarkerBand2.FlatAppearance.BorderSize = 0;
			this.rbMarkerBand2.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
			this.rbMarkerBand2.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
			this.rbMarkerBand2.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
			this.toolTip.SetToolTip(this.rbMarkerBand2, "Полоса 2");
			// 
			// panelMarkerPoints
			// 
			this.panelMarkerPoints.Location = new System.Drawing.Point(528, 111);
			// 
			// labelTimeTo
			// 
			labelTimeTo.AutoSize = true;
			labelTimeTo.Location = new System.Drawing.Point(65, 22);
			labelTimeTo.Name = "labelTimeTo";
			labelTimeTo.Size = new System.Drawing.Size(19, 13);
			labelTimeTo.TabIndex = 2;
			labelTimeTo.Text = "до";
			// 
			// labelTime
			// 
			labelTime.AutoSize = true;
			labelTime.Location = new System.Drawing.Point(42, 4);
			labelTime.Name = "labelTime";
			labelTime.Size = new System.Drawing.Size(66, 13);
			labelTime.TabIndex = 0;
			labelTime.Text = "Время [мс]:";
			// 
			// labelHarmonics
			// 
			labelHarmonics.AutoSize = true;
			labelHarmonics.Location = new System.Drawing.Point(39, 48);
			labelHarmonics.Name = "labelHarmonics";
			labelHarmonics.Size = new System.Drawing.Size(66, 13);
			labelHarmonics.TabIndex = 4;
			labelHarmonics.Text = "Гармоники:";
			// 
			// labelSpinFreq
			// 
			labelSpinFreq.AutoSize = true;
			labelSpinFreq.Location = new System.Drawing.Point(27, 6);
			labelSpinFreq.Name = "labelSpinFreq";
			labelSpinFreq.Size = new System.Drawing.Size(43, 13);
			labelSpinFreq.TabIndex = 0;
			labelSpinFreq.Text = "Fo [Гц]:";
			// 
			// labelHarmonicsTo
			// 
			labelHarmonicsTo.AutoSize = true;
			labelHarmonicsTo.Location = new System.Drawing.Point(65, 65);
			labelHarmonicsTo.Name = "labelHarmonicsTo";
			labelHarmonicsTo.Size = new System.Drawing.Size(19, 13);
			labelHarmonicsTo.TabIndex = 6;
			labelHarmonicsTo.Text = "до";
			// 
			// labelPeriod
			// 
			labelPeriod.AutoSize = true;
			labelPeriod.Location = new System.Drawing.Point(11, 28);
			labelPeriod.Name = "labelPeriod";
			labelPeriod.Size = new System.Drawing.Size(60, 13);
			labelPeriod.TabIndex = 2;
			labelPeriod.Text = "Периодов:";
			// 
			// labelFreq
			// 
			labelFreq.AutoSize = true;
			labelFreq.Location = new System.Drawing.Point(39, 46);
			labelFreq.Name = "labelFreq";
			labelFreq.Size = new System.Drawing.Size(73, 13);
			labelFreq.TabIndex = 4;
			labelFreq.Text = "Частота [Гц]:";
			// 
			// labelFreqTo
			// 
			labelFreqTo.AutoSize = true;
			labelFreqTo.Location = new System.Drawing.Point(65, 63);
			labelFreqTo.Name = "labelFreqTo";
			labelFreqTo.Size = new System.Drawing.Size(19, 13);
			labelFreqTo.TabIndex = 6;
			labelFreqTo.Text = "до";
			// 
			// panelAddition
			// 
			this.panelAddition.BackColor = System.Drawing.SystemColors.InactiveCaption;
			this.panelAddition.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
			this.panelAddition.Controls.Add(this.chbHarmonics);
			this.panelAddition.Controls.Add(this.chbFixWindow);
			this.panelAddition.Controls.Add(labelFreq);
			this.panelAddition.Controls.Add(labelFreqTo);
			this.panelAddition.Controls.Add(this.numFreqTo);
			this.panelAddition.Controls.Add(this.numFreqFrom);
			this.panelAddition.Controls.Add(labelTimeTo);
			this.panelAddition.Controls.Add(labelTime);
			this.panelAddition.Controls.Add(this.numTimeTo);
			this.panelAddition.Controls.Add(this.numTimeFrom);
			this.panelAddition.Location = new System.Drawing.Point(0, 57);
			this.panelAddition.Name = "panelAddition";
			this.panelAddition.Size = new System.Drawing.Size(152, 133);
			this.panelAddition.TabIndex = 3;
			this.panelAddition.Visible = false;
			// 
			// chbHarmonics
			// 
			this.chbHarmonics.AutoSize = true;
			this.chbHarmonics.Location = new System.Drawing.Point(4, 108);
			this.chbHarmonics.Name = "chbHarmonics";
			this.chbHarmonics.Size = new System.Drawing.Size(146, 17);
			this.chbHarmonics.TabIndex = 9;
			this.chbHarmonics.Text = "Задавать гармониками";
			this.chbHarmonics.UseVisualStyleBackColor = true;
			this.chbHarmonics.CheckedChanged += new System.EventHandler(this.chbHarmonics_CheckedChanged);
			// 
			// chbFixWindow
			// 
			this.chbFixWindow.AutoSize = true;
			this.chbFixWindow.Location = new System.Drawing.Point(4, 87);
			this.chbFixWindow.Name = "chbFixWindow";
			this.chbFixWindow.Size = new System.Drawing.Size(136, 17);
			this.chbFixWindow.TabIndex = 8;
			this.chbFixWindow.Text = "Фиксированное окно";
			this.chbFixWindow.UseVisualStyleBackColor = true;
			this.chbFixWindow.CheckedChanged += new System.EventHandler(this.chbFixWindow_CheckedChanged);
			// 
			// numFreqTo
			// 
			this.numFreqTo.DecimalPlaces = 2;
			this.numFreqTo.Location = new System.Drawing.Point(86, 61);
			this.numFreqTo.Maximum = new decimal(new int[] {
            10000000,
            0,
            0,
            0});
			this.numFreqTo.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
			this.numFreqTo.Name = "numFreqTo";
			this.numFreqTo.Size = new System.Drawing.Size(60, 20);
			this.numFreqTo.TabIndex = 7;
			this.numFreqTo.Value = new decimal(new int[] {
            400,
            0,
            0,
            0});
			// 
			// numFreqFrom
			// 
			this.numFreqFrom.DecimalPlaces = 2;
			this.numFreqFrom.Location = new System.Drawing.Point(4, 61);
			this.numFreqFrom.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
			this.numFreqFrom.Name = "numFreqFrom";
			this.numFreqFrom.Size = new System.Drawing.Size(60, 20);
			this.numFreqFrom.TabIndex = 5;
			this.numFreqFrom.Value = new decimal(new int[] {
            50,
            0,
            0,
            0});
			// 
			// numTimeTo
			// 
			this.numTimeTo.DecimalPlaces = 2;
			this.numTimeTo.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
			this.numTimeTo.Location = new System.Drawing.Point(86, 20);
			this.numTimeTo.Maximum = new decimal(new int[] {
            1410065408,
            2,
            0,
            0});
			this.numTimeTo.Minimum = new decimal(new int[] {
            5,
            0,
            0,
            65536});
			this.numTimeTo.Name = "numTimeTo";
			this.numTimeTo.Size = new System.Drawing.Size(60, 20);
			this.numTimeTo.TabIndex = 3;
			this.numTimeTo.Value = new decimal(new int[] {
            200,
            0,
            0,
            0});
			// 
			// numTimeFrom
			// 
			this.numTimeFrom.DecimalPlaces = 2;
			this.numTimeFrom.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
			this.numTimeFrom.Location = new System.Drawing.Point(4, 20);
			this.numTimeFrom.Maximum = new decimal(new int[] {
            10000000,
            0,
            0,
            0});
			this.numTimeFrom.Name = "numTimeFrom";
			this.numTimeFrom.Size = new System.Drawing.Size(60, 20);
			this.numTimeFrom.TabIndex = 1;
			this.numTimeFrom.Value = new decimal(new int[] {
            5,
            0,
            0,
            0});
			// 
			// numSpinFreq
			// 
			this.numSpinFreq.DecimalPlaces = 2;
			this.numSpinFreq.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
			this.numSpinFreq.Location = new System.Drawing.Point(86, 4);
			this.numSpinFreq.Maximum = new decimal(new int[] {
            1410065408,
            2,
            0,
            0});
			this.numSpinFreq.Name = "numSpinFreq";
			this.numSpinFreq.Size = new System.Drawing.Size(60, 20);
			this.numSpinFreq.TabIndex = 1;
			this.numSpinFreq.Value = new decimal(new int[] {
            5,
            0,
            0,
            0});
			// 
			// numHarmTo
			// 
			this.numHarmTo.DecimalPlaces = 2;
			this.numHarmTo.Location = new System.Drawing.Point(86, 63);
			this.numHarmTo.Maximum = new decimal(new int[] {
            10000000,
            0,
            0,
            0});
			this.numHarmTo.Name = "numHarmTo";
			this.numHarmTo.Size = new System.Drawing.Size(60, 20);
			this.numHarmTo.TabIndex = 7;
			this.numHarmTo.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
			// 
			// numHarmFrom
			// 
			this.numHarmFrom.DecimalPlaces = 2;
			this.numHarmFrom.Location = new System.Drawing.Point(4, 63);
			this.numHarmFrom.Maximum = new decimal(new int[] {
            100000,
            0,
            0,
            0});
			this.numHarmFrom.Name = "numHarmFrom";
			this.numHarmFrom.Size = new System.Drawing.Size(60, 20);
			this.numHarmFrom.TabIndex = 5;
			// 
			// numPeriod
			// 
			this.numPeriod.DecimalPlaces = 2;
			this.numPeriod.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
			this.numPeriod.Location = new System.Drawing.Point(86, 26);
			this.numPeriod.Maximum = new decimal(new int[] {
            1410065408,
            2,
            0,
            0});
			this.numPeriod.Name = "numPeriod";
			this.numPeriod.Size = new System.Drawing.Size(60, 20);
			this.numPeriod.TabIndex = 3;
			this.numPeriod.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
			// 
			// panelHarmonics
			// 
			this.panelHarmonics.BackColor = System.Drawing.SystemColors.InactiveCaption;
			this.panelHarmonics.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
			this.panelHarmonics.Controls.Add(labelPeriod);
			this.panelHarmonics.Controls.Add(labelSpinFreq);
			this.panelHarmonics.Controls.Add(this.numPeriod);
			this.panelHarmonics.Controls.Add(this.numHarmFrom);
			this.panelHarmonics.Controls.Add(labelHarmonics);
			this.panelHarmonics.Controls.Add(this.numHarmTo);
			this.panelHarmonics.Controls.Add(this.numSpinFreq);
			this.panelHarmonics.Controls.Add(labelHarmonicsTo);
			this.panelHarmonics.Location = new System.Drawing.Point(0, 189);
			this.panelHarmonics.Name = "panelHarmonics";
			this.panelHarmonics.Size = new System.Drawing.Size(152, 89);
			this.panelHarmonics.TabIndex = 4;
			this.panelHarmonics.Visible = false;
			// 
			// OrbitsForm
			// 
			this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
			this.ClientSize = new System.Drawing.Size(704, 209);
			this.Name = "OrbitsForm";
			this.Text = "Орбита";
			this.panelMain.ResumeLayout(false);
			this.panelMain.PerformLayout();
			this.panelAcsSeriesList.ResumeLayout(false);
			this.panelMarkerPoints.ResumeLayout(false);
			this.panelAddition.ResumeLayout(false);
			this.panelAddition.PerformLayout();
			((System.ComponentModel.ISupportInitialize)(this.numFreqTo)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numFreqFrom)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numTimeTo)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numTimeFrom)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numSpinFreq)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numHarmTo)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numHarmFrom)).EndInit();
			((System.ComponentModel.ISupportInitialize)(this.numPeriod)).EndInit();
			this.panelHarmonics.ResumeLayout(false);
			this.panelHarmonics.PerformLayout();
			this.ResumeLayout(false);

        }

        #endregion

        private System.Windows.Forms.Panel panelAddition;
        private System.Windows.Forms.NumericUpDown numTimeTo;
        private System.Windows.Forms.NumericUpDown numTimeFrom;
        private System.Windows.Forms.Panel panelHarmonics;
        private System.Windows.Forms.NumericUpDown numPeriod;
        private System.Windows.Forms.NumericUpDown numHarmFrom;
        private System.Windows.Forms.NumericUpDown numHarmTo;
        private System.Windows.Forms.NumericUpDown numSpinFreq;
        private System.Windows.Forms.CheckBox chbFixWindow;
        private System.Windows.Forms.NumericUpDown numFreqTo;
        private System.Windows.Forms.NumericUpDown numFreqFrom;
        private System.Windows.Forms.CheckBox chbHarmonics;


    }
}