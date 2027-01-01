namespace DSP.Visualizers
{
    partial class AnalysisSpectrumForm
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
          System.Windows.Forms.Label labelAmplLevel;
          System.Windows.Forms.Label labelMarkerMode;
          System.Windows.Forms.Panel panelSettings;
          System.Windows.Forms.SplitContainer scCharts;
          System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(AnalysisSpectrumForm));
          this.labelTitle = new System.Windows.Forms.Label();
          this.chbInterpolate = new System.Windows.Forms.CheckBox();
          this.numAmplLevel = new System.Windows.Forms.NumericUpDown();
          this.cbMarkerMode = new System.Windows.Forms.ComboBox();
          this.chartSpectr = new Dew.Signal.Tee.SpectrumChart();
          this.cursorSpectr = new Steema.TeeChart.Tools.CursorTool();
          this.cursorAmplFilter = new Steema.TeeChart.Tools.CursorTool();
          this.chartPhase = new Dew.Signal.Tee.SpectrumChart();
          this.cursorPhase = new Steema.TeeChart.Tools.CursorTool();
          this.panelMain = new System.Windows.Forms.Panel();
          labelAmplLevel = new System.Windows.Forms.Label();
          labelMarkerMode = new System.Windows.Forms.Label();
          panelSettings = new System.Windows.Forms.Panel();
          scCharts = new System.Windows.Forms.SplitContainer();
          panelSettings.SuspendLayout();
          ((System.ComponentModel.ISupportInitialize)(this.numAmplLevel)).BeginInit();
          scCharts.Panel1.SuspendLayout();
          scCharts.Panel2.SuspendLayout();
          scCharts.SuspendLayout();
          this.panelMain.SuspendLayout();
          this.SuspendLayout();
          // 
          // labelAmplLevel
          // 
          labelAmplLevel.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
          labelAmplLevel.AutoSize = true;
          labelAmplLevel.Location = new System.Drawing.Point(373, 6);
          labelAmplLevel.Name = "labelAmplLevel";
          labelAmplLevel.Size = new System.Drawing.Size(74, 13);
          labelAmplLevel.TabIndex = 2;
          labelAmplLevel.Text = "Фильтрация:";
          // 
          // labelMarkerMode
          // 
          labelMarkerMode.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
          labelMarkerMode.AutoSize = true;
          labelMarkerMode.Location = new System.Drawing.Point(190, 6);
          labelMarkerMode.Name = "labelMarkerMode";
          labelMarkerMode.Size = new System.Drawing.Size(49, 13);
          labelMarkerMode.TabIndex = 0;
          labelMarkerMode.Text = "Маркер:";
          // 
          // panelSettings
          // 
          panelSettings.BackColor = System.Drawing.SystemColors.InactiveCaption;
          panelSettings.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
          panelSettings.Controls.Add(this.labelTitle);
          panelSettings.Controls.Add(this.chbInterpolate);
          panelSettings.Controls.Add(labelMarkerMode);
          panelSettings.Controls.Add(this.numAmplLevel);
          panelSettings.Controls.Add(labelAmplLevel);
          panelSettings.Controls.Add(this.cbMarkerMode);
          panelSettings.Dock = System.Windows.Forms.DockStyle.Top;
          panelSettings.Location = new System.Drawing.Point(0, 0);
          panelSettings.Name = "panelSettings";
          panelSettings.Size = new System.Drawing.Size(624, 28);
          panelSettings.TabIndex = 0;
          // 
          // labelTitle
          // 
          this.labelTitle.AutoSize = true;
          this.labelTitle.Font = new System.Drawing.Font("Microsoft Sans Serif", 9F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
          this.labelTitle.Location = new System.Drawing.Point(9, 6);
          this.labelTitle.Name = "labelTitle";
          this.labelTitle.Size = new System.Drawing.Size(98, 15);
          this.labelTitle.TabIndex = 5;
          this.labelTitle.Text = "Анализ спектра";
          // 
          // chbInterpolate
          // 
          this.chbInterpolate.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
          this.chbInterpolate.AutoSize = true;
          this.chbInterpolate.Location = new System.Drawing.Point(520, 5);
          this.chbInterpolate.Name = "chbInterpolate";
          this.chbInterpolate.Size = new System.Drawing.Size(99, 17);
          this.chbInterpolate.TabIndex = 4;
          this.chbInterpolate.Text = "Интерполяция";
          this.chbInterpolate.UseVisualStyleBackColor = true;
          this.chbInterpolate.CheckedChanged += new System.EventHandler(this.chbInterpolate_CheckedChanged);
          // 
          // numAmplLevel
          // 
          this.numAmplLevel.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
          this.numAmplLevel.DecimalPlaces = 3;
          this.numAmplLevel.Increment = new decimal(new int[] {
            1,
            0,
            0,
            196608});
          this.numAmplLevel.Location = new System.Drawing.Point(449, 3);
          this.numAmplLevel.Maximum = new decimal(new int[] {
            1000,
            0,
            0,
            0});
          this.numAmplLevel.Name = "numAmplLevel";
          this.numAmplLevel.Size = new System.Drawing.Size(62, 20);
          this.numAmplLevel.TabIndex = 3;
          this.numAmplLevel.ValueChanged += new System.EventHandler(this.numAmplLevel_ValueChanged);
          // 
          // cbMarkerMode
          // 
          this.cbMarkerMode.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
          this.cbMarkerMode.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
          this.cbMarkerMode.Items.AddRange(new object[] {
            "Свободный стиль",
            "Один пик",
            "Ряды",
            "Боковая полоса 1",
            "Боковая полоса 2"});
          this.cbMarkerMode.Location = new System.Drawing.Point(241, 2);
          this.cbMarkerMode.Name = "cbMarkerMode";
          this.cbMarkerMode.Size = new System.Drawing.Size(124, 21);
          this.cbMarkerMode.TabIndex = 1;
          this.cbMarkerMode.SelectedIndexChanged += new System.EventHandler(this.cbMarkerMode_SelectedIndexChanged);
          // 
          // scCharts
          // 
          scCharts.Dock = System.Windows.Forms.DockStyle.Fill;
          scCharts.Location = new System.Drawing.Point(0, 0);
          scCharts.Name = "scCharts";
          scCharts.Orientation = System.Windows.Forms.Orientation.Horizontal;
          // 
          // scCharts.Panel1
          // 
          scCharts.Panel1.Controls.Add(this.chartSpectr);
          scCharts.Panel1.Controls.Add(panelSettings);
          // 
          // scCharts.Panel2
          // 
          scCharts.Panel2.Controls.Add(this.chartPhase);
          scCharts.Size = new System.Drawing.Size(624, 202);
          scCharts.SplitterDistance = 104;
          scCharts.TabIndex = 0;
          scCharts.TabStop = false;
          // 
          // chartSpectr
          // 
          // 
          // 
          // 
          this.chartSpectr.Aspect.View3D = false;
          this.chartSpectr.Aspect.ZOffset = 0D;
          // 
          // 
          // 
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartSpectr.Axes.Bottom.Labels.Separation = 0;
          this.chartSpectr.Axes.Bottom.MaximumOffset = 5;
          this.chartSpectr.Axes.Bottom.MinimumOffset = 5;
          // 
          // 
          // 
          this.chartSpectr.Axes.Bottom.MinorTicks.Visible = false;
          // 
          // 
          // 
          this.chartSpectr.Axes.Bottom.Title.Caption = "Частота [Гц]";
          this.chartSpectr.Axes.Bottom.Title.Lines = new string[] {
        "Частота [Гц]"};
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartSpectr.Axes.Left.Labels.ValueFormat = "#,##0.#####";
          this.chartSpectr.Axes.Left.MaximumOffset = 5;
          this.chartSpectr.Axes.Left.MinimumOffset = 5;
          // 
          // 
          // 
          this.chartSpectr.Axes.Left.Title.Caption = "Ед.Измерения";
          this.chartSpectr.Axes.Left.Title.Lines = new string[] {
        "Ед.Измерения"};
          this.chartSpectr.BackColor = System.Drawing.Color.Gainsboro;
          this.chartSpectr.Color = System.Drawing.Color.Gainsboro;
          this.chartSpectr.Cursor = System.Windows.Forms.Cursors.Default;
          this.chartSpectr.Dock = System.Windows.Forms.DockStyle.Fill;
          // 
          // 
          // 
          this.chartSpectr.Header.Lines = new string[] {
        ""};
          this.chartSpectr.Header.Visible = false;
          // 
          // 
          // 
          this.chartSpectr.Legend.Visible = false;
          this.chartSpectr.Location = new System.Drawing.Point(0, 28);
          this.chartSpectr.Name = "chartSpectr";
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartSpectr.Panel.Brush.Color = System.Drawing.Color.Gainsboro;
          this.chartSpectr.Size = new System.Drawing.Size(624, 76);
          this.chartSpectr.SpectrumPart = Dew.Signal.Tee.SpectrumPart.sppAmplt;
          this.chartSpectr.TabIndex = 0;
          this.chartSpectr.TabStop = false;
          this.chartSpectr.Tools.Add(this.cursorSpectr);
          this.chartSpectr.Tools.Add(this.cursorAmplFilter);
          this.chartSpectr.UndoneZoom += new System.EventHandler(this.chart_UndoneZoom);
          this.chartSpectr.AfterDraw += new Steema.TeeChart.PaintChartEventHandler(this.chart_AfterDraw);
          this.chartSpectr.BeforeDraw += new Steema.TeeChart.PaintChartEventHandler(this.chart_BeforeDraw);
          this.chartSpectr.MouseClick += new System.Windows.Forms.MouseEventHandler(this.chart_MouseClick);
          // 
          // cursorSpectr
          // 
          this.cursorSpectr.FollowMouse = true;
          this.cursorSpectr.Style = Steema.TeeChart.Tools.CursorToolStyles.Vertical;
          this.cursorSpectr.Change += new Steema.TeeChart.Tools.CursorChangeEventHandler(this.cursor_Change);
          // 
          // cursorAmplFilter
          // 
          this.cursorAmplFilter.CursorClickTolerance = -1;
          this.cursorAmplFilter.Style = Steema.TeeChart.Tools.CursorToolStyles.Horizontal;
          // 
          // chartPhase
          // 
          // 
          // 
          // 
          this.chartPhase.Aspect.View3D = false;
          this.chartPhase.Aspect.ZOffset = 0D;
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartPhase.Axes.Bottom.MaximumOffset = 5;
          this.chartPhase.Axes.Bottom.MinimumOffset = 5;
          // 
          // 
          // 
          this.chartPhase.Axes.Bottom.Title.Caption = "Частота [Гц]";
          this.chartPhase.Axes.Bottom.Title.Lines = new string[] {
        "Частота [Гц]"};
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartPhase.Axes.Left.Labels.Style = Steema.TeeChart.AxisLabelStyle.Value;
          this.chartPhase.Axes.Left.Labels.ValueFormat = "#,##0.#####";
          this.chartPhase.Axes.Left.MaximumOffset = 5;
          this.chartPhase.Axes.Left.MinimumOffset = 5;
          // 
          // 
          // 
          this.chartPhase.Axes.Left.Title.Caption = "Градусы";
          this.chartPhase.Axes.Left.Title.Lines = new string[] {
        "Градусы"};
          this.chartPhase.BackColor = System.Drawing.SystemColors.Info;
          this.chartPhase.Color = System.Drawing.Color.Gainsboro;
          this.chartPhase.Cursor = System.Windows.Forms.Cursors.Default;
          this.chartPhase.Dock = System.Windows.Forms.DockStyle.Fill;
          // 
          // 
          // 
          this.chartPhase.Header.Lines = new string[] {
        ""};
          this.chartPhase.Header.Visible = false;
          // 
          // 
          // 
          this.chartPhase.Legend.Visible = false;
          this.chartPhase.Location = new System.Drawing.Point(0, 0);
          this.chartPhase.Name = "chartPhase";
          // 
          // 
          // 
          // 
          // 
          // 
          this.chartPhase.Panel.Brush.Color = System.Drawing.Color.Gainsboro;
          this.chartPhase.Panel.MarginBottom = 3D;
          this.chartPhase.Panel.MarginTop = 3D;
          this.chartPhase.Size = new System.Drawing.Size(624, 94);
          this.chartPhase.SpectrumPart = Dew.Signal.Tee.SpectrumPart.sppPhase;
          // 
          // 
          // 
          this.chartPhase.SubHeader.AdjustFrame = false;
          this.chartPhase.SubHeader.Alignment = System.Drawing.StringAlignment.Near;
          this.chartPhase.TabIndex = 0;
          this.chartPhase.TabStop = false;
          this.chartPhase.Tools.Add(this.cursorPhase);
          this.chartPhase.Scroll += new System.EventHandler(this.ChartPhase_Zoomed);
          this.chartPhase.Zoomed += new System.EventHandler(this.ChartPhase_Zoomed);
          this.chartPhase.UndoneZoom += new System.EventHandler(this.chart_UndoneZoom);
          this.chartPhase.AfterDraw += new Steema.TeeChart.PaintChartEventHandler(this.chart_AfterDraw);
          this.chartPhase.BeforeDraw += new Steema.TeeChart.PaintChartEventHandler(this.chart_BeforeDraw);
          this.chartPhase.MouseClick += new System.Windows.Forms.MouseEventHandler(this.chart_MouseClick);
          // 
          // cursorPhase
          // 
          this.cursorPhase.FollowMouse = true;
          this.cursorPhase.Style = Steema.TeeChart.Tools.CursorToolStyles.Vertical;
          this.cursorPhase.Change += new Steema.TeeChart.Tools.CursorChangeEventHandler(this.cursor_Change);
          // 
          // panelMain
          // 
          this.panelMain.Controls.Add(scCharts);
          this.panelMain.Dock = System.Windows.Forms.DockStyle.Fill;
          this.panelMain.Location = new System.Drawing.Point(0, 0);
          this.panelMain.Name = "panelMain";
          this.panelMain.Size = new System.Drawing.Size(624, 202);
          this.panelMain.TabIndex = 0;
          // 
          // AnalysisSpectrumForm
          // 
          this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
          this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
          this.BackColor = System.Drawing.SystemColors.Info;
          this.ClientSize = new System.Drawing.Size(624, 202);
          this.Controls.Add(this.panelMain);
          this.DoubleBuffered = true;
          this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
          this.Name = "AnalysisSpectrumForm";
          this.SizeGripStyle = System.Windows.Forms.SizeGripStyle.Hide;
          this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
          this.Text = "Анализ спектра";
          this.FormClosing += new System.Windows.Forms.FormClosingEventHandler(this.AnalysisSpectrumForm_FormClosing);
          panelSettings.ResumeLayout(false);
          panelSettings.PerformLayout();
          ((System.ComponentModel.ISupportInitialize)(this.numAmplLevel)).EndInit();
          scCharts.Panel1.ResumeLayout(false);
          scCharts.Panel2.ResumeLayout(false);
          scCharts.ResumeLayout(false);
          this.panelMain.ResumeLayout(false);
          this.ResumeLayout(false);

        }

        #endregion

        private Dew.Signal.Tee.SpectrumChart chartSpectr;
        private System.Windows.Forms.ComboBox cbMarkerMode;
        private Dew.Signal.Tee.SpectrumChart chartPhase;
        private System.Windows.Forms.NumericUpDown numAmplLevel;
        private System.Windows.Forms.Panel panelMain;
        private Steema.TeeChart.Tools.CursorTool cursorAmplFilter;
        private Steema.TeeChart.Tools.CursorTool cursorSpectr;
        private Steema.TeeChart.Tools.CursorTool cursorPhase;
        private System.Windows.Forms.CheckBox chbInterpolate;
        private System.Windows.Forms.Label labelTitle;



    }
}